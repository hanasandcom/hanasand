const MAX_IMAGE_COUNT = 4
const MAX_IMAGE_BYTES = 4 * 1024 * 1024
const MAX_TOTAL_BYTES = 8 * 1024 * 1024
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])

export async function encodePromptImages(files: FileList | File[]) {
    const images = Array.from(files)
    if (images.length > MAX_IMAGE_COUNT) throw new Error(`Attach up to ${MAX_IMAGE_COUNT} images per message.`)
    if (images.some(file => !ALLOWED_TYPES.has(file.type))) throw new Error('Use JPEG, PNG, WebP, or GIF images.')
    if (images.some(file => file.size > MAX_IMAGE_BYTES)) throw new Error('Each image must be 4 MB or smaller.')
    if (images.reduce((total, file) => total + file.size, 0) > MAX_TOTAL_BYTES) throw new Error('Attached images must total 8 MB or less.')
    return Promise.all(images.map(file => readAsDataUrl(file)))
}

function readAsDataUrl(file: File) {
    return file.arrayBuffer().then((buffer) => {
        const bytes = new Uint8Array(buffer)
        let binary = ''
        for (let offset = 0; offset < bytes.length; offset += 0x8000) {
            binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000))
        }
        return `data:${file.type};base64,${btoa(binary)}`
    }).catch(() => { throw new Error(`Could not read ${file.name}.`) })
}
