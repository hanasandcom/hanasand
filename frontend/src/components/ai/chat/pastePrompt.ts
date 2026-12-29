import type { ClipboardEvent } from 'react'
import { createFileList } from '../workbench/promptPortalMessages'

// Only text pasted into this composer can be a request. Filenames alone confer no trust.
const pasted = new WeakMap<File, string>()
const threshold = 16 * 1024

export function promptFile(text: string, files: File[]) {
    if (text.length <= threshold && new TextEncoder().encode(text).length <= threshold) return null
    const names = new Set(files.map(file => file.name.toLowerCase()))
    let name = 'prompt.txt'
    for (let n = 2; names.has(name); n++) name = 'prompt' + n + '.txt'
    const file = new File([text], name, { type: 'text/plain' })
    pasted.set(file, text)
    return file
}

export function pastePrompt(event: ClipboardEvent<HTMLTextAreaElement>, files: FileList | null,
    change: (files: FileList) => void, reset: () => void) {
    if (event.currentTarget.readOnly || event.defaultPrevented || event.clipboardData.files.length) return
    const existing = Array.from(files || [])
    const file = promptFile(event.clipboardData.getData('text/plain'), existing)
    if (!file) return
    const next = createFileList([...existing, file])
    if (!next || next.length !== existing.length + 1) return
    event.preventDefault()
    reset()
    change(next)
}

export function pastedRequest(prompt: string, files: File[]) {
    const parts: { type: 'text', text: string }[] = []
    const inputs = files.filter(file => pasted.has(file))
    if (prompt.trim() || !inputs.length || inputs.reduce((n, file) => n + file.size, 0) > 128 * 1024) return { files, parts }
    for (const file of inputs) {
        parts.push({ type: 'text', text: '\n[' + file.name + ']\n' })
        const text = pasted.get(file)!
        let chunk = '', bytes = 0
        for (const char of text) {
            const size = char.length === 2 ? 4 : char.charCodeAt(0) < 128 ? 1 : char.charCodeAt(0) < 2048 ? 2 : 3
            if (bytes + size > threshold) {
                parts.push({ type: 'text', text: chunk })
                chunk = ''
                bytes = 0
            }
            chunk += char
            bytes += size
        }
        if (chunk) parts.push({ type: 'text', text: chunk })
    }
    return { files: files.filter(file => !pasted.has(file)), parts }
}
