'use client'

import { useEffect, useRef, useState } from 'react'
import { GalleryHorizontalEnd, Paperclip, LoaderCircle, X } from 'lucide-react'
import { visionFile } from '../workbench/fileContext'
import { uploadChatImage } from '../workbench/imageAttachments'
import { mapImages, preparePreview } from '../workbench/imagePreview'
import Link from 'next/link'

type Props = {
    files: FileList | null;
    isAuthenticated: boolean;
    onFilesChange: (files: FileList | null) => void;
}

export default function ChatComposerAttachments(props: Props) {
    const fileInput = useRef<HTMLInputElement>(null)
    const previewDialog = useRef<HTMLDialogElement>(null)
    const [previews, setPreviews] = useState<Array<{ file: File, url: string }>>([])
    const [selectedPreview, setSelectedPreview] = useState<{ file: File, url: string } | null>(null)
    const [savingToLibrary, setSavingToLibrary] = useState(false)
    const [libraryStatus, setLibraryStatus] = useState<{ message: string, error: boolean } | null>(null)
    useEffect(() => {
        if (!props.files && fileInput.current) fileInput.current.value = ''
    }, [props.files])

    useEffect(() => {
        const next = Array.from(props.files || []).map(file => ({ file, url: URL.createObjectURL(file) }))
        if (props.isAuthenticated) void mapImages(next.map(item => item.file), preparePreview)
        setPreviews(next)
        setSelectedPreview(null)
        return () => next.forEach(preview => URL.revokeObjectURL(preview.url))
    }, [props.files])

    useEffect(() => {
        const dialog = previewDialog.current
        if (selectedPreview && dialog && !dialog.open) dialog.showModal()
        else if (!selectedPreview && dialog?.open) dialog.close()
    }, [selectedPreview])

    async function saveToLibrary() {
        if (!props.files?.length || savingToLibrary) return
        setSavingToLibrary(true)
        setLibraryStatus(null)
        try {
            const results = await mapImages(Array.from(props.files), async file => {
                const result = await uploadChatImage(file, 'library')
                return !!result && typeof result === 'object' && 'id' in result
            })
            const savedCount = results.filter(Boolean).length
            if (savedCount !== results.length) throw new Error(`Saved ${savedCount} of ${results.length} images.`)
            setLibraryStatus({ message: `Saved ${savedCount} images to your library.`, error: false })
        } catch (error) {
            setLibraryStatus({ message: error instanceof Error ? error.message : 'Could not save images to your library.', error: true })
        } finally {
            setSavingToLibrary(false)
        }
    }

    return (
        <>
            <button
                type='button'
                onClick={() => fileInput.current?.click()}
                aria-label='Attach files'
                title='Attach files'
                className={roundButton}
            >
                <Paperclip className='h-4 w-4' />
            </button>
            <input
                ref={fileInput}
                type='file'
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
                                className={'relative h-14 overflow-hidden rounded-lg border border-ui-border bg-ui-raised ' + (visionFile(file) ? 'w-14' : 'max-w-48')}
                            >
                                {!visionFile(file) ? <span title={file.name} className='flex h-full items-center gap-2 pl-3 pr-7 text-xs'>
                                    <Paperclip className='shrink-0' size={14} /><span className='truncate'>{file.name}</span>
                                </span> : <button
                                    type='button'
                                    aria-label={`Preview ${file.name}`}
                                    title={`Preview ${file.name}`}
                                    onClick={() => setSelectedPreview({ file, url })}
                                    className='block h-full w-full cursor-zoom-in'
                                >
                                    <img src={url} alt={`Attached image: ${file.name}`} className='h-full w-full object-cover' />
                                </button>}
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
                {previews.length} {previews.length === 1 ? 'file' : 'files'}
            </span> : null}
            {previews.length && previews.every(item => visionFile(item.file)) && props.isAuthenticated ? <div className='flex w-full flex-wrap items-center gap-2'>
                <button
                    type='button'
                    disabled={savingToLibrary}
                    onClick={() => void saveToLibrary()}
                    className={[
                        'inline-flex h-8 items-center gap-1.5 rounded-lg border border-ui-border px-2.5',
                        'text-xs font-medium text-ui-muted transition hover:bg-ui-raised hover:text-ui-text disabled:opacity-60',
                    ].join(' ')}
                >
                    {savingToLibrary
                        ? <LoaderCircle className='h-3.5 w-3.5 animate-spin' />
                        : <GalleryHorizontalEnd className='h-3.5 w-3.5' />}
                    {savingToLibrary ? 'Saving…' : 'Save to library'}
                </button>
                {libraryStatus ? <span
                    role={libraryStatus.error ? 'alert' : 'status'}
                    className={libraryStatus.error ? 'text-xs text-ui-danger' : 'text-xs text-ui-success'}
                >
                    {libraryStatus.message}
                    {!libraryStatus.error ? <Link href='/gallery' className='ml-1 underline underline-offset-2'>Open library</Link> : null}
                </span> : null}
            </div> : null}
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
