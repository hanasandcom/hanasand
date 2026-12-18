import { postFile } from '@/utils/files/post'

export const MAX_PROMPT_IMAGE_COUNT = 25
const MAX_IMAGE_BYTES = 4 * 1024 * 1024
export const MAX_PROMPT_TOTAL_IMAGE_BYTES = 8 * 1024 * 1024
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

export async function encodePromptImages(files: FileList | File[]) {
    const images = validatePromptImages(files)
    return Promise.all(images.map(file => readAsDataUrl(file)))
}

export function validatePromptImages(files: FileList | File[]) {
    const images = Array.from(files).filter(file => file.size > 0)
    if (images.length > MAX_PROMPT_IMAGE_COUNT) throw new Error(`Attach up to ${MAX_PROMPT_IMAGE_COUNT} images per message.`)
    if (images.some(file => !ALLOWED_TYPES.has(file.type))) throw new Error('Use JPEG, PNG, or WebP images.')
    if (images.some(file => file.size > MAX_IMAGE_BYTES)) throw new Error('Each image must be 4 MB or smaller.')
    const totalBytes = images.reduce((total, file) => total + file.size, 0)
    if (totalBytes > MAX_PROMPT_TOTAL_IMAGE_BYTES) throw new Error('Attached images must total 8 MB or less.')
    return images
}

export async function uploadPrivatePromptImages(files: FileList | File[]) {
    const images = validatePromptImages(files)
    return Promise.all(images.map(async file => {
        const result = await postFile({ name: file.name, file, type: file.type, restorePrivate: true })
        if (!result || typeof result !== 'object' || !('id' in result) || typeof result.id !== 'string') {
            throw new Error(`Could not upload ${file.name} to this chat.`)
        }
        return { id: result.id, name: file.name, type: file.type, size: file.size }
    }))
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
