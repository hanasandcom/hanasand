import { createRoot } from 'react-dom/client'
import { AttachmentViewer } from './AttachmentViewer'
import { attachmentKind } from './attachmentTypes'

export function previewTarget(prompt: string, files: FileList | File[] | null) {
    if (!files || !/^(?:please\s+)?(?:preview|open|display|show|render|view)\b/i.test(prompt.trim())) return
    const models = Array.from(files).filter(file => attachmentKind(file.name, file.type) === '3D')
    if (models.length === 1) return models[0]
}

export function previousPreviewTarget<T extends { name: string, type: string }>(prompt: string, records: T[]) {
    if (!/^(?:(?:can|could|would) you\s+)?(?:please\s+)?(?:preview|open|display|show|render|view)\b/i.test(prompt.trim())) return
    const models = records.filter(item => attachmentKind(item.name, item.type) === '3D')
    const named = models.filter(item => prompt.toLowerCase().includes(item.name.toLowerCase()))
    if (named.length === 1) return named[0]
    if (models.length !== 1) return
    const model = models[0]
    const extension = model.name.split('.').pop()?.toLowerCase()
    const words = prompt.toLowerCase().split(/[^a-z0-9]+/)
    if (extension && words.includes(extension) || /\b(?:3d|mesh|uploaded model|model preview)\b/i.test(prompt)
        || (records.length === 1 && /\b(?:it|this|the model|my model|the file)[.!?]*$/i.test(prompt.trim()))) return model
}

export function openModelPreview(file: File, companionFiles: File[] = []) {
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    return new Promise<string>(resolve => {
        let settled = false
        // Model conversion can take longer than the old 8s guess, especially for
        // OBJ files with large geometry. Wait for the viewer's real result instead
        // of telling inference that a model failed while it is still rendering.
        const timer = window.setTimeout(() => finish('The viewer did not report a result before its 31-second preview deadline.'), 31000)
        function finish(result: string) {
            if (settled) return
            settled = true
            window.clearTimeout(timer)
            resolve(result)
        }
        function close() {
            finish('Closed before the first frame.')
            root.unmount()
            host.remove()
        }
        root.render(<AttachmentViewer file={file} name={file.name} storageKey={crypto.randomUUID()}
            failed={false} close={close} onFrame={finish} companionFiles={companionFiles}/>)
    })
}
