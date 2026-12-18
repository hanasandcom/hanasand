'use client'

import { useEffect, useRef, useState } from 'react'
import config from '@/config'
import { getCookie } from 'hanasand/cookies'

type ChatAttachment = { id?: unknown, name?: unknown, type?: unknown }

export function ChatMessageAttachments({ files }: { files: unknown }) {
    const attachments = Array.isArray(files) ? files as ChatAttachment[] : []
    const container = useRef<HTMLDivElement>(null)
    const [nearViewport, setNearViewport] = useState(false)
    const keyed = attachments.flatMap((file, index) => typeof file?.id === 'string' && file.id.length > 0
        ? [{ id: file.id, name: typeof file.name === 'string' ? file.name : 'Image', index }]
        : [])
    const [urls, setUrls] = useState<Record<string, string>>({})

    useEffect(() => {
        const element = container.current
        if (!element) return
        if (typeof IntersectionObserver === 'undefined') {
            setNearViewport(true)
            return
        }
        const observer = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting) {
                setNearViewport(true)
                observer.disconnect()
            }
        }, { rootMargin: '240px' })
        observer.observe(element)
        return () => observer.disconnect()
    }, [keyed.map(file => file.id).join('|')])

    useEffect(() => {
        let active = true
        const objectUrls: string[] = []
        const token = getCookie('access_token')
        const userId = getCookie('id')
        if (!nearViewport || !token || !userId || !keyed.length) return
        setUrls({})
        keyed.forEach(async file => {
            try {
                const headers = { Authorization: `Bearer ${token}`, id: userId }
                const response = await fetch(`${config.url.cdn}/files/${encodeURIComponent(file.id)}?variant=thumbnail`, {
                    headers, credentials: 'include', cache: 'no-store',
                })
                if (!response.ok || !active) return
                const blob = await response.blob()
                if (!active) return
                const url = URL.createObjectURL(blob)
                objectUrls.push(url)
                setUrls(previous => ({ ...previous, [file.id]: url }))
            } catch {
                // Keep the filename visible when an individual preview is unavailable.
            }
        })
        return () => {
            active = false
            objectUrls.forEach(URL.revokeObjectURL)
        }
    }, [nearViewport, keyed.map(file => file.id).join('|')])

    if (!attachments.length) return null
    return <div ref={container} className='mt-3 flex flex-wrap gap-2' aria-label='Attached images'>
        {attachments.map((file, index) => {
            const id = typeof file?.id === 'string' ? file.id : ''
            const name = typeof file?.name === 'string' ? file.name : `Image ${index + 1}`
            const url = urls[id]
            return <div key={id || `${name}-${index}`} className={[
                'grid h-28 w-36 place-items-center overflow-hidden rounded-lg',
                'border border-ui-border bg-ui-canvas',
            ].join(' ')}>
                {url ? <img src={url} alt={name} loading='eager' className='h-full w-full object-cover' />
                    : <span className='px-2 text-center text-xs text-ui-muted'>{name}</span>}
            </div>
        })}
    </div>
}
