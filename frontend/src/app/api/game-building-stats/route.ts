export const dynamic = 'force-dynamic'

export async function GET() {
    const base = (process.env.GAME_SERVER_INTERNAL_URL || 'https://hanasand.com/game-api').replace(/\/$/, '')
    try {
        const response = await fetch(`${base}/building-stats`, { cache: 'no-store', signal: AbortSignal.timeout(5000) })
        if (!response.ok) throw new Error('Game building stats unavailable')
        return Response.json(await response.json(), { headers: { 'Cache-Control': 'no-store' } })
    } catch {
        return Response.json({ error: 'Game building stats unavailable' }, { status: 503 })
    }
}
