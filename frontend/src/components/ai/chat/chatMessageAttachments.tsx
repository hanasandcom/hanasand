'use client'

import { useEffect, useRef, useState } from 'react'
import config from '@/config'
import { getCookie } from 'hanasand/cookies'

type ChatAttachment = { id?: unknown, name?: unknown, uploading?: boolean }

export function ChatMessageAttachments({ files }: { files: unknown }) {
    if (!Array.isArray(files) || !files.length) return null
    return <div className='mt-3 flex flex-wrap gap-2' aria-label='Attached images'>
        {files.map((file: ChatAttachment, index) => {
            const id = typeof file?.id === 'string' ? file.id : ''
            const name = typeof file?.name === 'string' ? file.name : `Image ${index + 1}`
            return <div key={`${index}-${id}`} className={[
                'grid h-28 w-36 place-items-center overflow-hidden rounded-lg',
                'border border-ui-border bg-ui-canvas',
            ].join(' ')}>
                {file?.uploading ? <Skeleton name={name} /> : <Thumbnail id={id} name={name} />}
            </div>
        })}
    </div>
}

function Skeleton({ name }: { name: string }) {
    return <span className='h-full w-full bg-ui-muted/20 motion-safe:animate-pulse' role='status' aria-label={`Loading ${name}`} />
}

function Thumbnail({ id, name }: { id: string, name: string }) {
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
            : url === null ? <Skeleton name={name} /> : <span className='px-2 text-center text-xs text-ui-muted'>{name}</span>}
    </div>
}
