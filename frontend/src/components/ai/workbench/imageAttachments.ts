import { postFile } from '@/utils/files/post'

export const MAX_PROMPT_IMAGE_COUNT = 25
const MAX_IMAGE_BYTES = 4 * 1024 * 1024
export const MAX_PROMPT_TOTAL_IMAGE_BYTES = 8 * 1024 * 1024
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])

export async function encodePromptImages(files: FileList | File[]) {
    const images = validatePromptImages(files)
    return Promise.all(images.map(file => readAsDataUrl(file)))
}

export function validatePromptImages(files: FileList | File[]) {
    const images = Array.from(files).filter(file => file.size > 0)
    if (images.length > MAX_PROMPT_IMAGE_COUNT) throw new Error(`Attach up to ${MAX_PROMPT_IMAGE_COUNT} images per message.`)
    if (images.some(file => !ALLOWED_TYPES.has(file.type))) throw new Error('Use JPEG, PNG, WebP, or GIF images.')
    if (images.some(file => file.size > MAX_IMAGE_BYTES)) throw new Error('Each image must be 4 MB or smaller.')
    const totalBytes = images.reduce((total, file) => total + file.size, 0)
    if (totalBytes > MAX_PROMPT_TOTAL_IMAGE_BYTES) throw new Error('Attached images must total 8 MB or less.')
    return images
}

// The CDN shares one upload slot per second across chat and library saves.
let uploadQueue = Promise.resolve()
let nextUploadAt = 0

export function uploadChatImage(file: File, destination: 'private' | 'library') {
    const upload = uploadQueue.then(async () => {
        for (let attempt = 0; ; attempt++) {
            const wait = nextUploadAt - performance.now()
            if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait))
            nextUploadAt = performance.now() + 1050
            const result = await postFile({ name: file.name, file, type: file.type, restorePrivate: destination === 'private' })
            if (result !== 429 || attempt >= 2) return result
            nextUploadAt = performance.now() + 1050
        }
    })
    uploadQueue = upload.then(() => undefined, () => undefined)
    return upload
}

export async function uploadPrivatePromptImages(
    files: FileList | File[],
    onReady?: (index: number, file: { id: string, name: string, type: string }) => void
) {
    const images = validatePromptImages(files)
    const attachments = []
    for (const file of images) {
        const result = await uploadChatImage(file, 'private')
        if (!result || typeof result !== 'object' || !('id' in result) || typeof result.id !== 'string') {
            throw new Error(`Could not upload ${file.name} to this chat.`)
        }
        onReady?.(attachments.length, { id: result.id, name: file.name, type: file.type })
        attachments.push({ id: result.id, name: file.name, type: file.type, size: file.size })
    }
    return attachments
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

export function promptImageTransfer(socket: WebSocket, conversationId: string, messageId: string) {
    let active = false
    const send = (event: object) => socket.send(JSON.stringify({ conversationId, messageId, ...event }))
    return {
        async prepare(files: FileList | File[] | null | undefined, authenticated: boolean) {
            const images = validatePromptImages(files || [])
            if (!images.length) return { imageDataUrls: [], uploadedFiles: undefined }
            if (authenticated) {
                send({ type: 'image_slots', count: images.length })
                active = true
            }
            const [imageDataUrls, uploadedFiles] = await Promise.all([
                encodePromptImages(images),
                authenticated ? uploadPrivatePromptImages(images, (index, file) => {
                    if (active) send({ type: 'image_ready', index, file })
                }) : undefined,
            ])
            return { imageDataUrls, uploadedFiles }
        },
        published() { active = false },
        cancel() {
            if (active && socket.readyState === WebSocket.OPEN) send({ type: 'image_slots', count: 0 })
            active = false
        },
    }
}
