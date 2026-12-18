// Keep previews transient and separate from both conversation storage and model input.
const previews = new WeakMap<File, Promise<string | null>>()
export function validPreview(value: unknown): value is string {
    return typeof value === 'string' && value.length <= 12288 && /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(value)
}

export function preparePreview(file: File) {
    const cached = previews.get(file)
    if (cached) return cached
    const job = makePreview(file).catch(() => null)
    previews.set(file, job)
    return job
}

async function makePreview(file: File) {
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) return null
    const bitmap = await createImageBitmap(file)
    try {
        const canvas = document.createElement('canvas')
        const scale = Math.min(1, 160 / Math.max(bitmap.width, bitmap.height))
        canvas.width = Math.max(1, Math.round(bitmap.width * scale))
        canvas.height = Math.max(1, Math.round(bitmap.height * scale))
        const ctx = canvas.getContext('2d')
        if (!ctx) return null
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
        for (const quality of [0.65, 0.4, 0.2]) {
            const preview = canvas.toDataURL('image/jpeg', quality)
            if (validPreview(preview)) return preview
        }
        return null
    } finally { bitmap.close() }
}

export async function mapImages<T>(images: File[], work: (file: File, index: number) => Promise<T>) {
    const results = new Array<T>(images.length)
    let next = 0
    let failed = false
    const worker = async () => {
        while (!failed && next < images.length) {
            const index = next++
            try { results[index] = await work(images[index], index) }
            catch (error) { failed = true; throw error }
        }
    }
    await Promise.all(Array.from({ length: Math.min(4, images.length) }, worker))
    return results
}
