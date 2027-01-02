'use client'

import { useEffect, useState } from 'react'
import { safePublicTiUrl } from '../publicResultUrls'

type Note = {original?: string; label?: string}

export function usePublicationNotes(urls: (string | undefined | null)[]) {
    const [notes, setNotes] = useState<Record<string, Note>>({})
    const list = JSON.stringify([...new Set(urls.filter(Boolean))])
    useEffect(() => {
        const controller = new AbortController()
        async function load() {
            const entries: string[] = JSON.parse(list)
            const next: Record<string, Note> = {}
            for (let i = 0; i < entries.length; i += 100) {
                const batch = entries.slice(i, i + 100)
                const keys = await Promise.all(batch.map(async url => {
                    const bytes = new TextEncoder().encode(url.split(/[?#]/)[0])
                    const hash = await crypto.subtle.digest('SHA-256', bytes)
                    return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('')
                }))
                const response = await fetch('/api/ti/publication-notes', {
                    method: 'POST', headers: {'content-type': 'application/json'},
                    body: JSON.stringify(keys), signal: controller.signal,
                })
                if (!response.ok) return
                const data = await response.json()
                keys.forEach((key, j) => { if (data[key]) next[batch[j]] = data[key] })
            }
            if (!controller.signal.aborted) setNotes(next)
        }
        void load().catch(() => undefined)
        return () => controller.abort()
    }, [list])
    return notes
}

export function PublicationNote({url, note}: {url: string; note?: Note}) {
    if (!note) return null
    const href = safePublicTiUrl(note.original || url)
    if (!href) return null
    return <a href={href} className='block text-xs text-ui-muted hover:underline' target='_blank' rel='noopener noreferrer'>
        {note.label || new URL(href).hostname} ↗
    </a>
}
