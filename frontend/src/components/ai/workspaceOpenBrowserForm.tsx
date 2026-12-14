'use client'

import { useState } from 'react'
import type { FormEvent } from 'react'
import { ExternalLink, LoaderCircle } from 'lucide-react'

export function WorkspaceOpenBrowserForm({ canOpen, onOpenUrl }: {
    canOpen: boolean
    onOpenUrl: (url: string) => void | Promise<void>
}) {
    const [urlInput, setUrlInput] = useState('')
    const [urlError, setUrlError] = useState<string | null>(null)
    const [opening, setOpening] = useState(false)

    async function submitUrl(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (!canOpen || opening) return
        const rawUrl = urlInput.trim()
        if (!rawUrl) return
        let parsed: URL
        try {
            parsed = new URL(/^[a-z][a-z0-9+.-]*:/i.test(rawUrl) ? rawUrl : `https://${rawUrl}`)
        } catch {
            setUrlError('Enter a valid website address.')
            return
        }
        if (!['http:', 'https:'].includes(parsed.protocol)) {
            setUrlError('Only HTTP and HTTPS pages can be opened.')
            return
        }
        setOpening(true)
        setUrlError(null)
        try {
            await onOpenUrl(parsed.toString())
            setUrlInput('')
        } catch (error) {
            setUrlError(error instanceof Error ? error.message : 'Could not open this page.')
        } finally {
            setOpening(false)
        }
    }

    return <>
        <form onSubmit={submitUrl} className='flex min-w-0 gap-2'>
            <input
                type='text'
                inputMode='url'
                aria-label='Open URL in browser'
                value={urlInput}
                onChange={event => setUrlInput(event.target.value)}
                placeholder='Enter a URL'
                disabled={!canOpen || opening}
                className={[
                    'min-w-0 flex-1 rounded-lg bg-ui-panel px-3 py-2 text-sm text-ui-text',
                    'outline outline-ui-border placeholder:text-ui-muted focus:outline-ui-primary/40',
                    'disabled:opacity-60',
                ].join(' ')}
            />
            <button
                type='submit'
                aria-label='Open URL'
                disabled={!canOpen || !urlInput.trim() || opening}
                className={[
                    'grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-ui-panel text-ui-text',
                    'outline outline-ui-border transition-colors hover:bg-ui-raised',
                    'disabled:cursor-not-allowed disabled:opacity-50',
                ].join(' ')}
            >
                {opening ? <LoaderCircle className='h-4 w-4 animate-spin' /> : <ExternalLink className='h-4 w-4' />}
            </button>
        </form>
        {urlError ? <p role='alert' className='text-xs text-ui-danger'>{urlError}</p> : null}
        {!canOpen ? <p className='text-xs text-ui-muted'>Close a browser tab to open another page.</p> : null}
    </>
}
