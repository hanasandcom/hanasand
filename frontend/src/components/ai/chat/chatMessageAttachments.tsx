'use client'

import { useEffect, useRef, useState } from 'react'
import { visionFile } from '../workbench/fileContext'
import { AttachmentCard } from './AttachmentCard'
import { validPreview } from '../workbench/imagePreview'
import config from '@/config'
import { getCookie } from 'hanasand/cookies'
import type { AttachmentReference } from './attachmentCitation'

type ChatAttachment = { type?: unknown, id?: unknown, name?: unknown, uploading?: boolean, preview?: unknown }

export function ChatMessageAttachments({ files, reference }: { files: unknown, reference?: AttachmentReference }) {
    if (!Array.isArray(files) || !files.length) return null
    return <div className='flex flex-wrap w-full items-start justify-end gap-2 [&:not(:last-child)]:mb-2' aria-label='Attached files'>
        {files.map((file: ChatAttachment, index) => {
            const id = typeof file?.id === 'string' ? file.id : ''
            const name = typeof file?.name === 'string' ? file.name : `Image ${index + 1}`
            if (typeof file.type === 'string' && !visionFile({ type: file.type })) {
                return <AttachmentCard siblings={files} mime={file.type} key={id || index} id={id} name={name} reference={reference}/>
            }
            const preview = validPreview(file?.preview) ? file.preview : undefined
            return <div key={`${index}-${id}`} className={[
                'grid size-32 place-items-center overflow-hidden rounded-2xl',
                'border border-ui-border bg-ui-canvas',
            ].join(' ')}>
                {file?.uploading ? <Preview name={name} preview={preview} /> : <Thumbnail id={id} name={name} preview={preview} />}
            </div>
        })}
    </div>
}

function Preview({ name, preview }: { name: string, preview?: string }) {
    return preview ? <img src={preview} alt={name} className='h-full w-full object-cover' /> : <Skeleton name={name} />
}

function Skeleton({ name }: { name: string }) {
    return <span className='h-full w-full bg-ui-muted/20 motion-safe:animate-pulse' role='status' aria-label={`Loading ${name}`} />
}

function Thumbnail({ id, name, preview }: { id: string, name: string, preview?: string }) {
    const ref = useRef<HTMLDivElement>(null)
    const [url, setUrl] = useState<string | null>(null)
    useEffect(() => {
        const token = getCookie('access_token')
        const userId = getCookie('id')
        if (!id || !token || !userId) {
            setUrl('')
            return
        }
        const controller = new AbortController()
        let objectUrl = ''
        async function load() {
            try {
                const response = await fetch(`${config.url.cdn}/files/${encodeURIComponent(id)}?variant=thumbnail`, {
                    headers: { Authorization: `Bearer ${token}`, id: String(userId) },
                    credentials: 'include', cache: 'no-store', signal: controller.signal,
                })
                if (!response.ok) throw new Error('Thumbnail unavailable')
                const blob = await response.blob()
                if (controller.signal.aborted) return
                objectUrl = URL.createObjectURL(blob)
                setUrl(objectUrl)
            } catch {
                if (!controller.signal.aborted) setUrl('')
            }
        }
        let observer: IntersectionObserver | undefined
        if (typeof IntersectionObserver === 'undefined' || !ref.current) void load()
        else {
            observer = new IntersectionObserver(([entry]) => {
                if (!entry.isIntersecting) return
                observer?.disconnect()
                void load()
            }, { rootMargin: '240px' })
            observer.observe(ref.current)
        }
        return () => {
            observer?.disconnect()
            controller.abort()
            if (objectUrl) URL.revokeObjectURL(objectUrl)
        }
    }, [id])
    return <div className='grid h-full w-full place-items-center' ref={ref}>
        {url ? <img src={url} alt={name} loading='eager' className='h-full w-full object-cover' />
            : url === null || preview ? <Preview name={name} preview={preview} />
                : <span className='px-2 text-center text-xs text-ui-muted'>{name}</span>}
    </div>
}
