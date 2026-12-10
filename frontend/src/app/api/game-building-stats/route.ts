export const dynamic = 'force-dynamic'

const CACHE_TTL_MS = 5000
let cached: { body: string; fetchedAt: number } | undefined
let pending: Promise<Response> | undefined

function response(body: string) {
    return new Response(body, {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    })
}

async function loadStats() {
    const base = (process.env.GAME_SERVER_INTERNAL_URL || 'https://hanasand.com/game-api').replace(
        /\/$/,
        '',
    )
    try {
        const result = await fetch(`${base}/building-stats`, {
            cache: 'no-store',
            signal: AbortSignal.timeout(5000),
        })
        if (!result.ok) throw new Error('Game building stats unavailable')
        const body = await result.text()
        cached = { body, fetchedAt: Date.now() }
        return response(body)
    } catch {
        if (cached) return response(cached.body)
        return Response.json(
            { error: 'Game building stats unavailable' },
            { status: 503, headers: { 'Cache-Control': 'no-store' } },
        )
    }
}

export async function GET() {
    if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) return response(cached.body)
    if (!pending)
        pending = loadStats().finally(() => {
            pending = undefined
        })
    return (await pending).clone()
}
