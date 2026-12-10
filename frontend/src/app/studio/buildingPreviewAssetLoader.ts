import type { Building } from './jsonPreview'

export async function loadPreviewAsset(
    cache: Map<string, Promise<Building | ArrayBuffer>>,
    path: string,
    onDownload?: (loaded: number, total: number) => void,
): Promise<Building | ArrayBuffer> {
    const cached = cache.get(path)
    if (cached) return cached
    const pending = fetch(path, { priority: 'high' })
        .then(async response => {
            if (!response.ok) throw new Error('Model unavailable')
            if (!path.toLowerCase().endsWith('.glb')) return response.json()
            if (!response.body) return response.arrayBuffer()
            const total = Number(response.headers.get('content-length')) || 0
            const reader = response.body.getReader()
            const chunks: Uint8Array[] = []
            let loaded = 0
            while (true) {
                const { done, value } = await reader.read()
                if (done) break
                if (!value) continue
                chunks.push(value)
                loaded += value.byteLength
                onDownload?.(loaded, total)
            }
            const data = new Uint8Array(loaded)
            let offset = 0
            for (const chunk of chunks) {
                data.set(chunk, offset)
                offset += chunk.byteLength
            }
            return data.buffer
        })
        .catch(error => {
            if (cache.get(path) === pending) cache.delete(path)
            throw error
        })
    cache.set(path, pending)
    return pending
}
