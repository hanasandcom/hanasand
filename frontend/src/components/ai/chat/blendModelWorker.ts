import { readBlend } from '@arcue/blend'

const MAX_BLEND_BYTES = 128 * 1024 * 1024

self.onmessage = async ({ data }: MessageEvent<{ file: File }>) => {
    try {
        const { file } = data
        if (file.size > MAX_BLEND_BYTES) throw Error('Blender preview is limited to 128 MB.')
        const scene = await readBlend(new Uint8Array(await file.arrayBuffer()))
        const transfer = new Set<ArrayBuffer>()
        const collect = (value: unknown): void => {
            if (ArrayBuffer.isView(value)) transfer.add(value.buffer as ArrayBuffer)
            else if (Array.isArray(value)) value.forEach(collect)
            else if (value && typeof value === 'object') Object.values(value).forEach(collect)
        }
        collect(scene)
        self.postMessage({ blend: scene }, [...transfer])
    } catch (error) {
        self.postMessage({ error: error instanceof Error ? error.message : 'Blender file could not be read.' })
    }
}
