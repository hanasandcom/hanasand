'use client'

import { useEffect, useState } from 'react'
import { ExternalLink, Globe2, X } from 'lucide-react'
import { WorkspaceOpenBrowserForm } from './workspaceOpenBrowserForm'

type BrowserTab = { id: string; url: string; title: string; openedAt: number }
const maxOpenTabs = 10
const signedInTimeoutSeconds = 28_800
const guestTimeoutSeconds = 600

export function WorkspaceBrowserPanel({ messages, isAuthenticated }: {
    messages: AIConversationMessage[]
    isAuthenticated: boolean
}) {
    const [tabs, setTabs] = useState<BrowserTab[]>([])
    const [selectedId, setSelectedId] = useState('')
    const selected = tabs.find((tab) => tab.id === selectedId) || tabs.at(-1) || null
    const timeoutSeconds = isAuthenticated ? signedInTimeoutSeconds : guestTimeoutSeconds

    function openUrl(url: string) {
        if (tabs.length >= maxOpenTabs) throw new Error('You can have up to 10 browser tabs open.')
        const id = crypto.randomUUID()
        setTabs((current) => [...current, { id, url, openedAt: Date.now(), title: hostname(url) || `Browser ${current.length + 1}` }])
        setSelectedId(id)
    }

    function closeTab(id: string) {
        setTabs((current) => {
            const next = current.filter((tab) => tab.id !== id)
            if (selectedId === id) setSelectedId(next.at(-1)?.id || '')
            return next
        })
    }

    useEffect(() => {
        if (isAuthenticated || !tabs.length) return
        const expiries = tabs.map((tab) => window.setTimeout(() => {
            setTabs((current) => current.filter((item) => item.id !== tab.id))
            setSelectedId((current) => current === tab.id ? '' : current)
        }, Math.max(0, tab.openedAt + guestTimeoutSeconds * 1000 - Date.now())))
        return () => expiries.forEach(window.clearTimeout)
    }, [isAuthenticated, tabs])

    const results = messages.flatMap((message, index) => {
        const metadata = message.metadata || {}
        if (metadata.tool !== 'browser_task' && !message.content.includes('Tool browser_task executed')) return []
        const url = stringValue(metadata.browserUrl) || browserResultUrl(message.content)
        const title = stringValue(metadata.browserTitle) || hostname(url) || `Browser result ${index + 1}`
        const state = stringValue(metadata.toolState) || 'completed'
        return [{ id: message.id, title, url, state }]
    })

    return <section aria-label='Browser tabs' className='min-w-0 space-y-3'>
        <div className='flex items-center justify-between gap-2'>
            <h3 className='text-sm font-medium text-ui-text'>Browsers</h3>
            <span className='text-xs text-ui-muted'>{tabs.length} open</span>
        </div>
        <WorkspaceOpenBrowserForm onOpenUrl={openUrl} canOpen={tabs.length < maxOpenTabs} />
        {tabs.length ? <>
            <div role='tablist' aria-label='Open browser tabs' className='flex min-w-0 gap-1 overflow-x-auto pb-1'>
                {tabs.map((tab) => <div key={tab.id} className='flex shrink-0 items-center rounded-md bg-ui-panel'>
                    <button
                        type='button'
                        role='tab'
                        aria-selected={selected?.id === tab.id}
                        onClick={() => setSelectedId(tab.id)}
                        className='max-w-36 truncate px-2.5 py-2 text-xs text-ui-text'
                    >{tab.title}</button>
                    <button
                        type='button'
                        aria-label={`Close ${tab.title}`}
                        onClick={() => closeTab(tab.id)}
                        className='mr-1 grid h-6 w-6 place-items-center rounded text-ui-muted hover:bg-ui-raised hover:text-ui-text'
                    ><X className='h-3.5 w-3.5' /></button>
                </div>)}
            </div>
            {tabs.map((tab) => <article
                key={tab.id}
                hidden={selected?.id !== tab.id}
                className='min-w-0 overflow-hidden rounded-lg bg-ui-panel outline outline-ui-border'
            >
                <div className='flex min-w-0 items-center justify-between gap-2 border-b border-ui-border/70 px-3 py-2'>
                    <div className='flex min-w-0 items-center gap-2 text-xs text-ui-muted'>
                        <span className='h-2 w-2 shrink-0 animate-pulse rounded-full bg-ui-primary' />
                        <span className='truncate'>Browsing {tab.title}…</span>
                    </div>
                    <a href={tab.url} target='_blank' rel='noopener noreferrer' aria-label={`Open ${tab.title} in a new tab`}
                        className='grid h-7 w-7 shrink-0 place-items-center rounded text-ui-muted hover:bg-ui-raised hover:text-ui-text'>
                        <ExternalLink className='h-3.5 w-3.5' />
                    </a>
                </div>
                <iframe
                    title={`Live isolated browser: ${tab.title}`}
                    src={`/sandbox?embed=1&timeoutSeconds=${timeoutSeconds}&target=${encodeURIComponent(tab.url)}`}
                    className='block h-64 w-full border-0 bg-ui-canvas'
                    allow='autoplay; clipboard-read; clipboard-write; fullscreen'
                    sandbox='allow-scripts allow-same-origin allow-forms allow-pointer-lock allow-popups allow-downloads'
                />
                <div className='truncate border-t border-ui-border/70 px-3 py-2 text-[11px] text-ui-muted' title={tab.url}>{tab.url}</div>
            </article>)}
        </> : <p className='rounded-lg bg-ui-panel p-3 text-xs leading-5 text-ui-muted'>
            Browser pages opened in this chat will appear here.
        </p>}
        {results.length ? <div className='space-y-2 border-t border-ui-border/70 pt-3'>
            <h4 className='text-xs font-medium text-ui-muted'>AI browser activity</h4>
            {results.slice(-5).reverse().map((result) => <div
                key={result.id}
                className='flex min-w-0 items-center gap-2 text-xs text-ui-muted'
            >
                {result.state === 'running'
                    ? <span className='h-2 w-2 animate-pulse rounded-full bg-ui-primary' />
                    : <Globe2 className='h-3.5 w-3.5 shrink-0' />}
                <span className='truncate'>{result.state === 'running' ? `Browsing ${result.title}…` : result.title}</span>
            </div>)}
        </div> : null}
    </section>
}

function stringValue(value: unknown) {
    return typeof value === 'string' ? value : ''
}

function browserResultUrl(content: string) {
    return content.match(/Tool browser_task executed for URL:\s*(\S+)/)?.[1] || ''
}

function hostname(url: string) {
    try { return new URL(url).hostname } catch { return '' }
}
