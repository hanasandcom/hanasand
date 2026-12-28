import { useState } from 'react'
import type { DragEvent } from 'react'

export function useAttachmentDrop(files: FileList | null, onChange: (files: FileList | null) => void) {
    const [dragging, setDragging] = useState(false)
    const handlers = {
        onDragEnter: (event: DragEvent<HTMLDivElement>) => {
            if (event.dataTransfer.types.includes('Files')) setDragging(true)
        },
        onDragOver: (event: DragEvent<HTMLDivElement>) => {
            if (event.dataTransfer.types.includes('Files')) event.preventDefault()
        },
        onDragLeave: (event: DragEvent<HTMLDivElement>) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false)
        },
        onDrop: (event: DragEvent<HTMLDivElement>) => {
            if (!event.dataTransfer.files.length) return
            event.preventDefault()
            setDragging(false)
            const transfer = new DataTransfer()
            Array.from(files || []).forEach(file => transfer.items.add(file))
            Array.from(event.dataTransfer.files).forEach(file => transfer.items.add(file))
            onChange(transfer.files)
        },
    }
    return { dragging, handlers }
}
