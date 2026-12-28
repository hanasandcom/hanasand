import { createHash } from 'node:crypto'
import { approvedDiff } from '@/utils/approvedDiff'
import { openReviewFiles } from '@/utils/reviewFiles'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { NextRequest, NextResponse } from 'next/server'
import requireApiSession from '@/utils/proxy/requireApiSession'
import { isHanasandOrganizationMember } from '@/utils/organizations/hanasandMembership'
import type { CodeInventory, ReviewEvent } from '@/utils/codeReviewTypes'
import config from '@/config'
import serverDeviceProofHeaders from '@/utils/auth/serverDeviceProofHeaders'

export const dynamic = 'force-dynamic'
let source: ReturnType<typeof openReviewFiles> | undefined
async function inventory(id?: string, versionOnly = false) {
    const directory = process.env.CODE_REVIEW_DIRECTORY || '/app/code-review'
    const status = await readFile(path.join(/* turbopackIgnore: true */ directory, 'status.json'), 'utf8')
    const sync = JSON.parse(status) as NonNullable<CodeInventory['sync']> & { revision?: string }
    source ??= openReviewFiles()
    const data = await source.read(id, versionOnly)
    const checked = Date.parse(sync.checkedAt || '')
    if (!Number.isFinite(checked) || Math.abs(Date.now() - checked) > 120000 || sync.revision !== data.revision) {
        sync.error = 'Git synchronization is behind. Showing the last indexed version.'
    }
    return { ...data, sync }
}
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' } })
async function memberSession(request: NextRequest) {
    const session = await requireApiSession(request)
    if ('response' in session) return { response: session.response }
    try {
        if (!await isHanasandOrganizationMember(session.identity.token, session.identity.id, session.identity)) return { response: json({ error: 'Membership in the Hanasand organization is required to view source code.' }, 403) }
        return { session: session.identity }
    } catch { return { response: json({ error: 'Organization membership could not be checked. Please retry.' }, 503) }
    }
}
async function reviews(identity: { id: string, token: string }, suffix = '', body?: unknown, internal = false) {
    if (internal && !process.env.VM_API_TOKEN) throw new Error('Review access is not configured.')
    const token = internal ? process.env.VM_API_TOKEN! : identity.token
    const response = await fetch(`${config.url.api}/thesis/code-reviews${suffix}`, {
        method: body ? 'POST' : 'GET', headers: { ...await serverDeviceProofHeaders(internal ? undefined : identity), Authorization: `Bearer ${token}`, id: internal ? '' : identity.id, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined, cache: 'no-store', signal: AbortSignal.timeout(15000),
    })
    if (!response.ok) throw new Error('Review storage is unavailable. Please retry.')
    return response.json()
}
export async function GET(request: NextRequest) {
    const access = await memberSession(request)
    if ('response' in access) return access.response
    try {
        const internal = !access.session.canEditInternalPages
        const id = request.nextUrl.searchParams.get('id')
        if (id) {
            const item = (await inventory(id)).nodes[0]
            if (!item) return json({ error: 'This item is not in the current release. Refresh the inventory.' }, 404)
            const before = request.nextUrl.searchParams.get('before')
            const history = await reviews(access.session, '?' + new URLSearchParams({ id, ...(before ? { before } : {}) }), undefined, internal)
            const latest = (history as ReviewEvent[])[0]
            const base = !before && latest?.approved && latest.review_hash !== item.reviewHash
                ? await source?.previous(item.file, latest.review_hash) : undefined
            const diff = !before ? approvedDiff(item, latest, () => base) : undefined
            return json({ item, history, diff })
        }
        const events = await reviews(access.session, '', undefined, internal) as ReviewEvent[]
        const hash = createHash('sha256').update(JSON.stringify(events.map(event => event.event_id))).digest('hex')
        const since = request.nextUrl.searchParams.get('since')
        if (since) {
            const { revision, sync } = await inventory(undefined, true)
            if (since === hash + ':' + revision && sync.phase === 'ready' && !sync.error && !sync.warning) {
                return new NextResponse(null, { status: 204, headers: { 'Cache-Control': 'private, no-store' } })
            }
        }
        const data = await inventory()
        const byId = new Map(events.map(event => [event.item_id, event]))
        const nodes = data.nodes.map(item => ({ ...item, review: byId.get(item.id) }))
        return json({ ...data, hash, release: data.revision, nodes })
    } catch { return json({ error: 'The code inventory or review history could not be loaded. Please retry.' }, 503) }
}
export async function POST(request: NextRequest) {
    const access = await memberSession(request)
    if ('response' in access) return access.response
    try {
        const origin = request.headers.get('origin')
        if (!origin || !URL.canParse(origin) || new URL(origin).host !== request.headers.get('host') || !access.session.canEditInternalPages) return json({ error: 'Hanasand organization owners and editors can review source code.' }, 403)
        const input = await request.json().catch(() => null)
        if (typeof input?.id !== 'string' || !input.id) return json({ error: 'Invalid file.' }, 400)
        const data = await inventory(input.id)
        if (data.sync && (data.sync.phase !== 'ready' || data.sync.error)) return json({ error: 'Git is being synchronized. Wait for the current version before approving.' }, 409)
        const item = data.nodes.find(node => node.id === input?.id)
        if (!item || typeof input.approved !== 'boolean' || typeof input.eventId !== 'string') return json({ error: 'Invalid review.' }, 400)
        if (input.reviewHash !== item.reviewHash || input.sha256 !== item.sha256) return json({ error: 'This item changed. Refresh and review the current version before approving.' }, 409)
        return json(await reviews(access.session, '', { id: item.id, sha256: item.sha256, reviewHash: item.reviewHash, approved: input.approved, eventId: input.eventId }))
    } catch { return json({ error: 'The review could not be saved. Please retry.' }, 503) }
}
