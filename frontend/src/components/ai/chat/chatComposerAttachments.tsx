'use client'

import { useEffect, useRef, useState } from 'react'
import { Image, X } from 'lucide-react'
import { MAX_PROMPT_IMAGE_COUNT } from '../workbench/imageAttachments'

type Props = {
    files: FileList | null;
    onFilesChange: (files: FileList | null) => void;
}

export default function ChatComposerAttachments(props: Props) {
    const fileInput = useRef<HTMLInputElement>(null)
    const previewDialog = useRef<HTMLDialogElement>(null)
    const [previews, setPreviews] = useState<Array<{ file: File, url: string }>>([])
    const [selectedPreview, setSelectedPreview] = useState<{ file: File, url: string } | null>(null)
    useEffect(() => {
        if (!props.files && fileInput.current) fileInput.current.value = ''
    }, [props.files])

    useEffect(() => {
        const next = Array.from(props.files || []).map(file => ({ file, url: URL.createObjectURL(file) }))
        setPreviews(next)
        setSelectedPreview(null)
        return () => next.forEach(preview => URL.revokeObjectURL(preview.url))
    }, [props.files])

    useEffect(() => {
        const dialog = previewDialog.current
        if (selectedPreview && dialog && !dialog.open) dialog.showModal()
        else if (!selectedPreview && dialog?.open) dialog.close()
    }, [selectedPreview])

    return (
        <>
            <button
                type='button'
                onClick={() => fileInput.current?.click()}
                aria-label='Attach images'
                title={`Attach up to ${MAX_PROMPT_IMAGE_COUNT} images`}
                className={roundButton}
            >
                <Image className='h-4 w-4' />
            </button>
            <input
                ref={fileInput}
                type='file'
                accept='image/jpeg,image/png,image/webp,image/gif'
                multiple
                onChange={(event) => props.onFilesChange(event.target.files)}
                className='sr-only'
            />
            {previews.length
                ? (
                    <div className='flex w-full flex-wrap gap-2 py-1'>
                        {previews.map(({ file, url }, index) => (
                            <div
                                key={`${file.name}-${file.lastModified}`}
                                className='relative h-14 w-14 overflow-hidden rounded-lg border border-ui-border bg-ui-raised'
                            >
                                <button
                                    type='button'
                                    aria-label={`Preview ${file.name}`}
                                    title={`Preview ${file.name}`}
                                    onClick={() => setSelectedPreview({ file, url })}
                                    className='block h-full w-full cursor-zoom-in'
                                >
                                    <img src={url} alt={`Attached image: ${file.name}`} className='h-full w-full object-cover' />
                                </button>
                                <button
                                    type='button'
                                    aria-label={`Remove ${file.name}`}
                                    onClick={() => removeImage(index)}
                                    className={[
                                        'absolute right-0.5 top-0.5 grid h-5 w-5 place-items-center',
                                        'rounded-full bg-ui-canvas/90 text-ui-text',
                                    ].join(' ')}
                                >
                                    <X className='h-3 w-3' />
                                </button>
                            </div>
                        ))}
                    </div>
                )
                : null}
            {previews.length ? <span className='w-full text-[11px] text-ui-muted'>
                {previews.length}/{MAX_PROMPT_IMAGE_COUNT} images · 4 MB each · 8 MB total
            </span> : null}
            <dialog
                ref={previewDialog}
                aria-label={selectedPreview ? `Preview image ${selectedPreview.file.name}` : 'Image preview'}
                onClick={event => { if (event.target === event.currentTarget) setSelectedPreview(null) }}
                onClose={() => setSelectedPreview(null)}
                className={[
                    'm-auto max-h-[calc(100dvh-1rem)] max-w-[calc(100vw-1rem)] overflow-hidden',
                    'rounded-xl border border-ui-border bg-ui-panel p-2 text-ui-text shadow-2xl',
                    'backdrop:bg-black/85 backdrop:backdrop-blur-sm',
                ].join(' ')}
            >
                {selectedPreview ? <>
                    <div className='flex items-center justify-between gap-3 pb-2'>
                        <span className='min-w-0 truncate px-1 text-xs text-ui-muted'>{selectedPreview.file.name}</span>
                        <button
                            type='button'
                            aria-label='Close image preview'
                            onClick={() => setSelectedPreview(null)}
                            className={[
                                'grid h-8 w-8 shrink-0 place-items-center rounded-full text-ui-muted',
                                'hover:bg-ui-raised hover:text-ui-text',
                            ].join(' ')}
                        ><X className='h-4 w-4' /></button>
                    </div>
                    <img
                        src={selectedPreview.url}
                        alt={`Full-size preview: ${selectedPreview.file.name}`}
                        className='max-h-[calc(100dvh-4rem)] max-w-[calc(100vw-2rem)] rounded-lg object-contain'
                    />
                </> : null}
            </dialog>
        </>
    )

    function removeImage(index: number) {
        const transfer = new DataTransfer()
        Array.from(props.files || []).forEach((item, itemIndex) => {
            if (itemIndex !== index) transfer.items.add(item)
        })
        props.onFilesChange(transfer.files.length ? transfer.files : null)
    }
}

const roundButton =
    'grid h-9 w-9 place-items-center rounded-full text-ui-muted transition hover:bg-ui-raised hover:text-ui-text'
