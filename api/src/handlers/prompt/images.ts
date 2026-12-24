export const MAX_PROMPT_IMAGE_COUNT = 25
const MAX_IMAGE_BYTES = 4 * 1024 * 1024
export const MAX_PROMPT_TOTAL_IMAGE_BYTES = 8 * 1024 * 1024
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])

export function validatePromptImages(files: File[]) {
    const images = Array.from(files).filter(file => file.size > 0)
    if (images.length > MAX_PROMPT_IMAGE_COUNT) throw new Error(`Attach up to ${MAX_PROMPT_IMAGE_COUNT} images per message.`)
    if (images.some(file => !ALLOWED_TYPES.has(file.type))) throw new Error('Use JPEG, PNG, WebP, or GIF images.')
    if (images.some(file => file.size > MAX_IMAGE_BYTES)) throw new Error('Each image must be 4 MB or smaller.')
    const totalBytes = images.reduce((total, file) => total + file.size, 0)
    if (totalBytes > MAX_PROMPT_TOTAL_IMAGE_BYTES) throw new Error('Attached images must total 8 MB or less.')
    return images
}
