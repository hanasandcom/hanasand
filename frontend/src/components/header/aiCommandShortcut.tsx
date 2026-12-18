'use client'

import { CommandSearch } from './siteSearch/CommandSearch'
import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'
import { Sparkles, X } from 'lucide-react'
import type { AIWorkbenchInitialData } from '@/components/ai/workbench/initialData'

const AIPageClient = dynamic(() => import('@/app/ai/pageClient'), { ssr: false })

export default function AICommandShortcut({ isAuthenticated, id }: { isAuthenticated: boolean, id: string }) {
    const [open, setOpen] = useState(false)

    useEffect(() => {
        function onKeyDown(event: KeyboardEvent) {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
                event.preventDefault()
                setOpen((current) => !current)
            } else if (event.key === 'Escape') {
                setOpen(false)
            }
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
    }, [])

    if (!open) return <button
        type='button'
        onClick={() => setOpen(true)}
        aria-label='Open Hanasand AI command composer'
        aria-keyshortcuts='Meta+K Control+K'
        title='Ask AI (⌘K)'
        className={[
            'hidden h-10 items-center gap-2 rounded-lg border border-ui-border bg-ui-raised px-3',
            'text-sm font-semibold text-ui-muted transition hover:bg-ui-canvas hover:text-ui-text md:inline-flex',
        ].join(' ')}
    >
        <Sparkles className='h-4 w-4' />
        <span className='hidden lg:inline'>Ask AI</span>
        <kbd className='rounded-md border border-ui-border bg-ui-panel px-1.5 py-0.5 text-[10px] font-semibold text-ui-muted'>⌘K</kbd>
    </button>
    const initialData: AIWorkbenchInitialData = {
        initialConversations: [],
        initialRepositories: [],
        initialDeployments: [],
        initialReleases: [],
        initialDeployQuota: null,
        initialOwnershipSummary: null,
        initialShares: [],
        initialRuntimeState: null,
        isAuthenticated,
        initialWorkspaceLoaded: !isAuthenticated,
        initialSessionExpired: false,
    }

    return <div
        className='fixed inset-0 z-[1100] bg-ui-scrim/75 p-2 backdrop-blur-sm sm:p-4'
        onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
            const link = event.target instanceof Element ? event.target.closest('a[href]') : null
            if (link instanceof HTMLAnchorElement && link.origin === window.location.origin
                && !link.target && !link.hasAttribute('download')) setOpen(false)
        }}
        role='dialog'
        aria-modal='true'
        aria-label='Hanasand AI command composer'
    >
        <div className={[
            'relative mx-auto h-full w-full max-w-[1500px] overflow-hidden rounded-2xl',
            'border border-ui-border bg-ui-canvas shadow-2xl',
        ].join(' ')}>
            <div className='absolute right-3 top-3 z-[1110]'>
                <button
                    type='button'
                    onClick={() => setOpen(false)}
                    aria-label='Close AI command composer'
                    title='Close (Esc)'
                    className={[
                        'grid h-10 w-10 place-items-center rounded-xl border border-ui-border bg-ui-panel',
                        'text-ui-muted shadow-sm transition hover:bg-ui-raised hover:text-ui-text',
                    ].join(' ')}
                ><X className='h-4 w-4' /></button>
            </div>
            <CommandSearch id={isAuthenticated ? id : ''} close={() => setOpen(false)}>
                <AIPageClient {...initialData} mode='compact' />
            </CommandSearch>
        </div>
    </div>
}
