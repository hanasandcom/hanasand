import { AssetFetchError, loadAsset } from '../assetCache'

export const dynamic = 'force-dynamic'

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(glb|json|png|webp|jpg)$/i.test(id)) return new Response(null, { status: 404 })
    try {
        const asset = await loadAsset(id)
        return new Response(asset.body, { headers: { 'Content-Type': asset.type, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } })
    } catch (error) {
        const failure = error instanceof AssetFetchError ? error : new AssetFetchError(503)
        const headers = new Headers({ 'Cache-Control': 'no-store' })
        if (failure.retryAfter) headers.set('Retry-After', failure.retryAfter)
        return new Response(null, { status: failure.status, headers })
    }
}
