import sharp from 'sharp'
import { AssetFetchError, loadAsset } from '../../building-assets/assetCache'

export const runtime = 'nodejs'
const cache = new Map<string, Promise<Buffer>>()

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|webp|jpg)$/i.test(id)) return new Response(null, { status: 404 })
    try {
        let thumbnail = cache.get(id)
        if (!thumbnail) {
            thumbnail = loadAsset(id).then(asset => {
                if (!['image/png', 'image/jpeg', 'image/webp'].includes(asset.type)) throw new AssetFetchError(415)
                return sharp(Buffer.from(asset.body), { limitInputPixels: 40_000_000 }).resize(112, 112, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 78 }).toBuffer()
            }).catch(error => { cache.delete(id); throw error })
            cache.set(id, thumbnail)
            if (cache.size > 256) cache.delete(cache.keys().next().value!)
        }
        const body = await thumbnail
        return new Response(new Uint8Array(body), { headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } })
    } catch (error) {
        return new Response(null, { status: error instanceof AssetFetchError ? error.status : 503, headers: { 'Cache-Control': 'no-store' } })
    }
}
