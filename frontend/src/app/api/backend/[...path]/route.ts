import { logsProxyTimeoutMs } from '@/utils/logs/proxyTimeout'
import { backendDeviceProofTarget } from '@/utils/auth/backendDeviceProofTarget'
import { activeOrganizationId } from '@/utils/organizations/serverWorkspace'
import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import config from '@/config'
import { authCookieOptions, setAuthCookie } from '@/utils/proxy/authResponses'
import { applyOrganizationId, backendTargetBase } from '@/utils/proxy/backendTarget'
import { isGuestBrowserTask } from '@/utils/proxy/guestBrowserTask'
import { vmCreateProxyTimeoutMs, vmCreateTimeoutMessage, vmLifecycleProxyTimeoutMs, vmSetupPlanProxyTimeoutMs } from '@/utils/vms/proxyTimeout'

type Context = {
    params: Promise<{ path?: string[] }>
}

const hopByHopHeaders = new Set([
    'connection', 'content-encoding', 'content-length', 'host', 'keep-alive',
    'proxy-authenticate', 'proxy-authorization', 'te', 'trailer', 'transfer-encoding', 'upgrade',
])

const BACKEND_PROXY_TIMEOUT_MS = Number(process.env.BACKEND_PROXY_TIMEOUT_MS || 12_000)

async function handler(req: NextRequest, context: Context) {
    const receivedAt = performance.now()
    const proofTarget = backendDeviceProofTarget(req)
    if (!proofTarget) return NextResponse.json({ error: 'Invalid device proof request target.' }, { status: 400 })
    const cookieStore = await cookies()
    // Prefer credentials explicitly sent for this request. Client-side AI calls
    // keep refreshed credentials in document.cookie and send them as headers;
    // a duplicate or older cookie must not override that current session.
    const token = bearerToken(req.headers.get('authorization')) || cookieStore.get('access_token')?.value || ''
    const id = req.headers.get('id') || cookieStore.get('id')?.value || ''

    const params = await context.params
    const pathSegments = params.path || []
    if (pathSegments[0] === 'browser' || pathSegments[0] === 'browser-stream') return NextResponse.json({ error: 'Browser is served by the standalone Browsers API.' }, { status: 410 })
    const anonymousAllowed = pathSegments[0] === 'logs' && pathSegments[1] === 'metrics' && pathSegments[2] === 'public'
    const guestBrowserTask = isGuestBrowserTask(
        pathSegments,
        req.headers.get('x-hanasand-browser-client-id'),
        req.headers.get('x-hanasand-browser-chat-id')
    )
    const delivery = pathSegments.join('/') === 'ai/delivery' && /^hdeploy_[0-9a-f]{64}$/.test(token)
    if (!delivery && (!token || !id) && !anonymousAllowed && !guestBrowserTask) {
        return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
    }

    const path = pathSegments.map(segment => encodeURIComponent(segment)).join('/')
    const impersonationToken = cookieStore.get('impersonation_token')?.value
    const routing = backendTargetBase(pathSegments, config.url.api, config.url.ai, process.env.FRONTEND_LOGS_API_URL, !impersonationToken)
    if (routing.blocked) return NextResponse.json({ error: routing.blocked }, { status: 501 })
    const targetBase = routing.url
    const target = new URL(`${targetBase}/${path}`)
    target.search = req.nextUrl.search
    const longLogSearch = pathSegments[0] === 'logs' && pathSegments[1] === 'search'
        && (target.searchParams.get('search')?.trim().length || 0) >= 12
    const rulePreview = req.method === 'POST' && pathSegments[0] === 'rules' && pathSegments[1] === 'preview'
    const browserTaskTimeout = req.method === 'POST' && pathSegments.join('/') === 'tools/browser/task'
        ? 35_000
        : 0
    const recovery = req.method === 'POST' && pathSegments.length === 2 && pathSegments[0] === 'service-recovery'
    const snapshots = pathSegments.length === 3 && pathSegments[0] === 'vm' && pathSegments[2] === 'snapshots'
    // A restore saves a safety copy before applying the requested snapshot. Each operation can take an hour.
    const snapshotTimeout = snapshots ? (req.method === 'POST' ? 7_500_000 : 150_000) : 0
    const vmLifecycleTimeout = vmLifecycleProxyTimeoutMs(req.method, pathSegments, BACKEND_PROXY_TIMEOUT_MS)
    const vmSetupPlanTimeout = vmSetupPlanProxyTimeoutMs(req.method, pathSegments, BACKEND_PROXY_TIMEOUT_MS)
    const vmCreateTimeout = vmCreateProxyTimeoutMs(req.method, pathSegments, BACKEND_PROXY_TIMEOUT_MS)
    if (['events', 'rules'].includes(pathSegments[0]) && !target.searchParams.has('organizationId')) {
        const organizationId = await activeOrganizationId()
        if (organizationId) target.searchParams.set('organizationId', organizationId)
    }
    if (routing.directLogsRead && !target.searchParams.has('organizationId')) {
        const organizationId = await activeOrganizationId()
        applyOrganizationId(target, organizationId)
    }

    const headers = new Headers()
    req.headers.forEach((value, key) => {
        const lower = key.toLowerCase()
        if (!hopByHopHeaders.has(lower) && lower !== 'authorization' && lower !== 'cookie' && lower !== 'id' && !lower.startsWith('x-impersonation')) {
            headers.set(key, value)
        }
    })
    const clickedAt = Number(headers.get('x-vm-start-click'))
    headers.delete('x-vm-start-click')
    if (vmLifecycleTimeout && pathSegments[2] === 'start' && Number.isSafeInteger(clickedAt) && Math.abs(Date.now() - clickedAt) < 10000) {
        // Diagnostic only. Client clocks are untrusted and never control the operation.
        console.info('VM Start timing', { clickedAt, proxyAt: Date.now() })
    }
    // The device proof is signed for the browser-facing Next route. Preserve
    // that request target when forwarding it to the API service, whose URL is
    // different behind this proxy.
    headers.set('x-device-proof-url', proofTarget.url)
    headers.set('x-device-proof-method', proofTarget.method)
    if (token) headers.set('Authorization', `Bearer ${token}`)
    if (id) headers.set('id', id)
    if (['notes', 'share', 'article', 'articles', 'thought', 'thoughts'].includes(pathSegments[0])) {
        headers.delete('x-organization-id')
        const organizationId = await activeOrganizationId()
        if (organizationId) headers.set('x-organization-id', organizationId)
    }
    if (pathSegments[0] === 'vm' || pathSegments[0] === 'vms') {
        headers.delete('x-organization-id')
        const organizationId = await activeOrganizationId()
        if (organizationId) headers.set('x-organization-id', organizationId)
    }

    if (impersonationToken) {
        headers.set('x-impersonation-token', impersonationToken)
    }

    let response: Response
    const upstreamAt = vmLifecycleTimeout ? performance.now() : 0
    try {
        const body = req.method === 'GET' || req.method === 'HEAD' || !req.headers.has('content-type') ? undefined : req.body
        response = await fetch(target, {
            method: req.method,
            headers,
            body,
            duplex: 'half',
            cache: 'no-store',
            signal: AbortSignal.timeout(Math.max(
                BACKEND_PROXY_TIMEOUT_MS,
                logsProxyTimeoutMs(req.method, pathSegments, BACKEND_PROXY_TIMEOUT_MS) || 0,
                browserTaskTimeout,
                req.method === 'POST' && pathSegments[0] === 'ai' &&
                    ['delivery', 'deployments', 'releases', 'release-controls'].includes(pathSegments[1]) ? 900_000 : 0,
                req.method==='POST' && pathSegments[0]==='applications' && pathSegments[2]==='compose' ? 300_000 : 0,
                recovery || pathSegments[0]==='service-console' || pathSegments[2]==='backups' ? 180_000 : 0,
                snapshotTimeout,
                // CPU transcription can use the worker's full 60-second budget.
                req.method === 'POST' && pathSegments.join('/') === 'ai/voice/transcribe' ? 65_000 : 0,
                longLogSearch || rulePreview ? 120_000 : 0,
                vmLifecycleTimeout || 0,
                vmSetupPlanTimeout || 0,
                vmCreateTimeout || 0,
            )),
        } as RequestInit & { duplex: 'half' })
    } catch (error) {
        const isTimeout = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')
        if (recovery || (snapshots && req.method === 'POST')) {
            return NextResponse.json({
                error: 'The operation could not be confirmed. It may still be running. Refresh its status before trying again.',
            }, { status: 503 })
        }
        return NextResponse.json({
            error: isTimeout
                ? vmCreateTimeout ? vmCreateTimeoutMessage : 'The backend service did not respond in time. Try again shortly; the dashboard is still available.'
                : 'The backend service is unavailable right now. Try again shortly.',
        }, { status: 503 })
    }

    const responseHeaders = new Headers()
    response.headers.forEach((value, key) => {
        const lower = key.toLowerCase()
        if (!hopByHopHeaders.has(lower) && lower !== 'set-cookie' && lower !== 'x-access-token' && lower !== 'x-access-token-expires-at') {
            responseHeaders.set(key, value)
        }
    })

    if (vmLifecycleTimeout) {
        const preparation = (upstreamAt - receivedAt).toFixed(1)
        const upstream = (performance.now() - upstreamAt).toFixed(1)
        responseHeaders.append('Server-Timing', `vm_proxy;dur=${preparation}, vm_upstream;dur=${upstream}`)
    }

    const next = new NextResponse(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: responseHeaders,
    })

    const refreshedToken = response.headers.get('x-access-token')
    if (refreshedToken) {
        const { sharedDomain, ...cookieOptions } = authCookieOptions(req)
        setAuthCookie(next, 'access_token', refreshedToken, {
            ...cookieOptions,
            expires: response.headers.get('x-access-token-expires-at')
                ? new Date(response.headers.get('x-access-token-expires-at') as string)
                : undefined,
        }, sharedDomain)
        const { createHash } = await import('node:crypto')
        next.headers.set('x-device-proof-token-hash', createHash('sha256').update(refreshedToken).digest('base64url'))
    }

    return next
}

function bearerToken(value: string | null) {
    if (!value?.startsWith('Bearer ')) {
        return ''
    }

    return value.slice('Bearer '.length).trim()
}

export const GET = handler
export const POST = handler
export const PUT = handler
export const PATCH = handler
export const DELETE = handler
