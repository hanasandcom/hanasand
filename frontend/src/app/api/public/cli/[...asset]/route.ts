import { readFile } from 'node:fs/promises'
import { store } from '@/app/download/releaseStore'

export async function GET(_: Request, context: { params: Promise<{ asset: string[] }> }) {
    const { asset } = await context.params
    const file = await store.resolve(asset)
    if (!file) return new Response(null, { status: 404 })
    const type = file.endsWith('.json') ? 'application/json' :
        file.endsWith('.sh') || file.endsWith('.ps1') ? 'text/plain; charset=utf-8' : 'application/octet-stream'
    try {
        const bytes = await readFile(file)
        return new Response(bytes, { headers: {
            'Content-Type': type,
            'Content-Length': String(bytes.length),
            'Cache-Control': asset.length === 3 ? 'public, max-age=31536000, immutable' : 'no-store',
            'X-Content-Type-Options': 'nosniff',
        } })
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return new Response(null, { status: 404 })
        throw error
    }
}
