import { visionFile } from './fileContext'
import { mapImages, preparePreview } from './imagePreview'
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

export async function uploadChatImage(file: File, destination: 'private' | 'library',
    onProgress?: (loaded: number, total: number) => void, signal?: AbortSignal, uploadKey?: string) {
    for (let attempt = 0; ; attempt++) {
        if (signal?.aborted) return null
        const result = await postFile({ name: file.name, file, type: file.type || 'application/octet-stream',
            restorePrivate: destination === 'private', onProgress, signal, uploadKey })
        if (result !== 429 || attempt >= 2) return result
        await new Promise<void>(resolve => {
            const timer = setTimeout(resolve, 1000 * (attempt + 1) + Math.random() * 250)
            signal?.addEventListener('abort', () => { clearTimeout(timer); resolve() }, { once: true })
        })
    }
}

export async function uploadPrivatePromptImages(
    files: FileList | File[],
    onReady?: (index: number, file: { id: string, name: string, type: string }) => void,
    onProgress?: (loaded: number, total: number) => void,
    signal?: AbortSignal,
) {
    // Pending requests belong to one attempt. Only successful results survive a retry.
    const pending = new Map<File, Promise<Uploaded>>()
    const images = Array.from(files)
    const total = images.reduce((sum, file) => sum + file.size, 0)
    const loaded = images.map(() => 0)
    onProgress?.(0, total)
    return mapImages(images, async (file, index) => {
        const report = (current: number, size: number) => {
            loaded[index] = Math.min(size, current)
            onProgress?.(loaded.reduce((sum, value) => sum + value, 0), total)
        }
        let uploaded = completedUploads.get(file)
        if (!uploaded) {
            let job = pending.get(file)
            if (!job) {
                job = uploadChatImage(file, 'private', report, signal, uploadKeyFor(file)).then(result => {
                    if (!result || typeof result !== 'object' || !('id' in result) || typeof result.id !== 'string') {
                        throw new Error(`Could not upload ${file.name} to this chat.`)
                    }
                    return { id: result.id, name: file.name, type: file.type || 'application/octet-stream', size: file.size }
                })
                pending.set(file, job)
            }
            uploaded = await job
            completedUploads.set(file, uploaded)
        }
        if (signal?.aborted) throw new Error('Upload cancelled.')
        onReady?.(index, { id: uploaded.id, name: file.name, type: uploaded.type })
        loaded[index] = file.size
        onProgress?.(loaded.reduce((sum, value) => sum + value, 0), total)
        return uploaded
    })
}

type Uploaded = { id: string, name: string, type: string, size: number }
const completedUploads = new WeakMap<File, Uploaded>()
const uploadKeys = new WeakMap<File, string>()

function uploadKeyFor(file: File) {
    let key = uploadKeys.get(file)
    if (!key) { key = crypto.randomUUID(); uploadKeys.set(file, key) }
    return key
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
        async prepare(files: FileList | File[] | null | undefined, authenticated: boolean,
            onProgress?: (loaded: number, total: number) => void, signal?: AbortSignal) {
            const images = Array.from(files || [])
            const vision = images.filter(visionFile)
            if (!authenticated && vision.length !== images.length) throw new Error('Sign in to attach files privately.')
            validatePromptImages(vision)
            if (!images.length) return { imageDataUrls: [], uploadedFiles: undefined }
            if (authenticated && vision.length === images.length) {
                send({ type: 'image_slots', count: images.length })
                active = true
                void mapImages(images, async (file, index) => {
                    const preview = await preparePreview(file)
                    if (active && preview && socket.readyState === WebSocket.OPEN) send({ type: 'image_preview', index, preview })
                }).catch(() => { /* Originals still use the authenticated CDN. */ })
            }
            const batch = new AbortController()
            const batchSignal = signal ? AbortSignal.any([signal, batch.signal]) : batch.signal
            const [imageDataUrls, uploadedFiles] = await Promise.all([
                encodePromptImages(vision),
                authenticated ? uploadPrivatePromptImages(images, (index, file) => {
                    if (active) send({ type: 'image_ready', index, file })
                }, onProgress, batchSignal) : undefined,
            ]).catch(error => {
                batch.abort()
                throw error
            })
            return { imageDataUrls, uploadedFiles }
        },
        published() { active = false },
        cancel() {
            if (active && socket.readyState === WebSocket.OPEN) send({ type: 'image_slots', count: 0 })
            active = false
        },
    }
}
