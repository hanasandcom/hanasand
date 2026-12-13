import type { FastifyReply, FastifyRequest } from 'fastify'
import tokenWrapper from '#utils/auth/tokenWrapper.ts'
import { applyAgentActionPolicy } from './agentActionPolicy.ts'
import { runIsolatedBrowserTask } from './browserTaskRunner.ts'
import { normalizeBrowserTaskActions } from './browserTaskActions.ts'

export default async function browserTaskTool(req: FastifyRequest, res: FastifyReply) {
    return browserTaskToolHandler(req, res, runIsolatedBrowserTask)
}

export function createBrowserTaskTool(runBrowserTask: typeof runIsolatedBrowserTask) {
    return (req: FastifyRequest, res: FastifyReply) => browserTaskToolHandler(req, res, runBrowserTask)
}

async function browserTaskToolHandler(
    req: FastifyRequest,
    res: FastifyReply,
    runBrowserTask: typeof runIsolatedBrowserTask
) {
    res.header('Cache-Control', 'no-store, no-cache, max-age=0, must-revalidate')
    res.header('Vary', 'Authorization, Cookie')

    const { valid, id: actorId } = await tokenWrapper(req, res)
    if (!valid) {
        return res.status(401).send({ error: 'Unauthorized.' })
    }

    const { url, timeoutMs, actions: rawActions } = req.body as {
        url?: string
        timeoutMs?: number
        captureScreenshot?: boolean
        actions?: unknown
    } ?? {}

    const actionsResult = normalizeBrowserTaskActions(rawActions)
    if ('error' in actionsResult) return res.status(400).send({ error: actionsResult.error })

    const targetResult = parseBrowserTaskTarget(url)
    if ('error' in targetResult) return res.status(400).send({ error: targetResult.error })
    const { target } = targetResult

    const policyResponse = await applyAgentActionPolicy(req, res, {
        action: 'browser_task',
        actorId,
        method: 'GET',
        target: target.toString(),
        metadata: { host: target.hostname },
    })
    if (policyResponse) return policyResponse

    const wantsProgress = req.headers.accept?.includes('text/event-stream') === true
    if (wantsProgress) {
        res.hijack()
        res.raw.writeHead(200, {
            ...res.raw.getHeaders(),
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-store, no-transform',
            Connection: 'keep-alive',
            'X-Accel-Buffering': 'no',
        })
    }
    const emit = (event: string, data: Record<string, unknown>) => {
        if (wantsProgress && !res.raw.destroyed) res.raw.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
    }

    const started = performance.now()
    const defaultTimeoutMs = actionsResult.actions.length ? 20_000 : 12_000
    const requestedTimeoutMs = typeof timeoutMs === 'number' && Number.isFinite(timeoutMs)
        ? timeoutMs
        : defaultTimeoutMs
    const boundedTimeoutMs = Math.max(1000, Math.min(requestedTimeoutMs, 30000))

    try {
        emit('progress', { stage: 'requesting', url: target.toString(), label: `Opening ${target.hostname} in an isolated browser` })
        const authorization = typeof req.headers.authorization === 'string' ? req.headers.authorization : undefined
        const cookie = typeof req.headers.cookie === 'string' ? req.headers.cookie : undefined
        const browserResult = await runBrowserTask({
            url: target,
            actorId: actorId || '',
            authorization,
            cookie,
            timeoutMs: boundedTimeoutMs,
            actions: actionsResult.actions,
            emit,
        })
        const result = {
            ...browserResult,
            elapsed_ms: Math.round(performance.now() - started),
            screenshotAvailable: Boolean(browserResult.screenshot),
            screenshot: undefined,
            textExcerpt: browserResult.textExcerpt
                    || 'The isolated browser captured a visual page frame. No rendered text was available.',
        }
        if (wantsProgress) {
            emit('complete', result)
            res.raw.end()
            return
        }
        return res.status(browserResult.ok ? 200 : 502).send(result)
    } catch (error) {
        const result = {
            ok: false,
            error: error instanceof Error ? error.message : String(error),
            elapsed_ms: Math.round(performance.now() - started),
            url: target.toString(),
            title: '',
            textExcerpt: '',
            structure: { headings: [], links: [], buttons: [], inputs: [], forms: [], hasViewportMeta: false },
            screenshotPath: null,
            consoleMessages: [],
            pageErrors: [error instanceof Error ? error.message : String(error)],
        }
        if (wantsProgress) {
            emit('error', result)
            res.raw.end()
            return
        }
        return res.status(502).send(result)
    }
}

function parseBrowserTaskTarget(url?: string): { target: URL } | { error: string } {
    if (!url) return { error: 'Missing url.' }

    let target: URL
    try {
        target = new URL(url)
    } catch {
        return { error: 'Invalid url.' }
    }

    if (!['http:', 'https:'].includes(target.protocol)) {
        return { error: 'Only http and https browser tasks are supported.' }
    }

    return { target }
}
