import config from '@/config'

export const dynamic = 'force-dynamic'

let cached: { body: string, fetchedAt: number } | undefined
let pending: Promise<Response> | undefined

async function loadCatalog() {
    try {
        const response = await fetch(`${config.url.api}/studio/buildings`, { cache: 'no-store', signal: AbortSignal.timeout(10000) })
        if ((response.status === 429 || response.status >= 500) && cached) return new Response(cached.body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
        const body = await response.text()
        if (response.ok) cached = { body, fetchedAt: Date.now() }
        return new Response(body, { status: response.status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
    } catch {
        if (cached) return new Response(cached.body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
        return Response.json({ error: 'Buildings could not be loaded.' }, { status: 503 })
    }
}

export async function GET() {
    if (cached && Date.now() - cached.fetchedAt < 5000) return new Response(cached.body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
    if (!pending) pending = loadCatalog().finally(() => { pending = undefined })
    return (await pending).clone()
}
