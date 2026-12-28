import { encodePromptImages } from './imageAttachments'
import { fileContext, visionFile } from './fileContext'
import { previousConversationFiles } from './previousAttachments'

export async function buildAttachmentContext(
    messages: AIConversationMessage[], thread: string | undefined,
    currentFiles: FileList | File[] | null, currentImages: string[],
    query = '',
    uploadedFiles: Array<{ id: string, name: string, type: string, size: number }> = [],
) {
    const previous = await previousConversationFiles(messages, thread)
    const current = Array.from(currentFiles || [])
    const unused = new Set(current)
    for (const item of uploadedFiles) {
        const file = [...unused].find(candidate => candidate.name === item.name && candidate.size === item.size)
        if (!file) continue
        Object.defineProperty(file, 'attachmentId', { value: item.id, configurable: true })
        unused.delete(file)
    }
    const currentImagesInFiles = current.filter(visionFile)
    let bytes = Math.max(0, 8 * 1024 * 1024 - currentImagesInFiles.reduce((sum, file) => sum + file.size, 0))
    let count = Math.max(0, 25 - currentImagesInFiles.length)
    const priorImages = previous.filter(visionFile).reverse().filter(file => {
        if (!count || file.size > 4 * 1024 * 1024 || bytes < file.size) return false
        bytes -= file.size
        count -= 1
        return true
    }).reverse()
    const priorData = priorImages.length ? await encodePromptImages(priorImages).catch(() => []) : []
    const images = [...currentImages, ...priorData]
    const text = await fileContext([...previous, ...current], images, query)
    return { images, text }
}
