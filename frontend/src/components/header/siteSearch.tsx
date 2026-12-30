'use client'

import { useRouter } from 'next/navigation'
import { shortcutTarget } from './siteSearch/quickActions'
import { useEffect, useState, useTransition } from 'react'
import { Maximize2, Search, X } from 'lucide-react'
import { homeChat } from './homeChat'
import AICommandShortcut from './aiCommandShortcut'
import { CommandSearch } from './siteSearch/CommandSearch'
import SearchField from './siteSearch/SearchField'

export { actorItems, caseItem, directThreatItem } from './siteSearch/searchData'

type Props = { id: string, token: boolean }

export default function SiteSearch(props: Props) {
    const router = useRouter()
    const [pending,start] = useTransition()
    const [open, setOpen] = useState(false)
    const [prompt, setPrompt] = useState<string>()
    useEffect(() => {
        function ask(event: Event) {
            setPrompt((event as CustomEvent<string>).detail)
            setOpen(true)
        }
        homeChat.addEventListener('open', ask)
        return () => homeChat.removeEventListener('open', ask)
    }, [])
    useEffect(() => {
        function shortcut(event: KeyboardEvent) {
            if (event.defaultPrevented || event.isComposing) return
            const target = props.token && props.id && !open && shortcutTarget(event)
            if (target && !document.querySelector('dialog[open],[aria-modal="true"]')) {
                event.preventDefault()
                start(()=>router.push(target))
                return
            }
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
                event.preventDefault()
                if (!event.repeat) { setPrompt(undefined); setOpen(current => !current) }
            } else if (event.key === 'Escape' && !event.defaultPrevented) setOpen(false)
        }
        window.addEventListener('keydown', shortcut)
        return () => window.removeEventListener('keydown', shortcut)
    }, [open,props.token,props.id,router])
    return <>
        {pending && <span role='status' aria-label='Opening page' className='fixed inset-x-0 top-0 h-0.5 animate-pulse bg-ui-primary motion-reduce:animate-none'/>}
        <button type='button' onClick={() => { setPrompt(undefined); setOpen(true) }} aria-label='Open search'
            title='Search (⌘K)' aria-keyshortcuts='Meta+K Control+K'
            className={['inline-flex h-10 items-center gap-2 rounded-lg border border-ui-border bg-ui-raised px-3',
                'max-md:w-10 max-md:justify-center max-md:px-0',
                'text-sm font-semibold text-ui-muted transition hover:bg-ui-canvas hover:text-ui-text'].join(' ')}>
            <Search className='h-4 w-4' />
            <span className='hidden lg:inline'>Search</span>
            <kbd className='hidden rounded-md border border-ui-border bg-ui-panel px-1.5 py-0.5 text-xs md:inline'>⌘K</kbd>
        </button>
        {open && <SearchDialog key={prompt} {...props} prompt={prompt} close={() => setOpen(false)} />}
    </>
}

function SearchDialog({ id, token, close, prompt }: Props & { prompt?: string; close: () => void }) {
    const [query, setQuery] = useState(prompt ?? '')
    const [chat, setChat] = useState(Boolean(prompt))
    const [expanded, setExpanded] = useState(prompt === '')
    const [turns, setTurns] = useState(0)
    const fullscreen = expanded || turns >= 2
    const control = 'grid h-9 w-9 place-items-center rounded-lg border border-ui-border bg-ui-panel'
        + ' text-ui-muted hover:bg-ui-raised hover:text-ui-text'
    const controls = <>
        {!fullscreen && <button type='button' className={control} aria-label='Open fullscreen' title='Open fullscreen'
            onClick={() => setExpanded(true)}><Maximize2 className='h-4 w-4' /></button>}
        <button type='button' className={control} aria-label='Close search' title='Close (Esc)' onClick={close}>
            <X className='h-4 w-4' />
        </button>
    </>
    return <div role='dialog' aria-modal='true' aria-label={chat || fullscreen ? 'Hanasand AI command composer' : 'Site search'}
        className={'fixed inset-0 z-[1200] bg-ui-canvas/70 backdrop-blur ' + (fullscreen ? 'p-2 sm:p-4' : 'px-3 py-[8dvh]')}
        onMouseDown={event => { if (event.target === event.currentTarget) close() }}
        onClick={event => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
            const link = event.target instanceof Element ? event.target.closest('a[href]') : null
            if (link instanceof HTMLAnchorElement && link.origin === location.origin
                && !link.target && !link.hasAttribute('download')) close()
        }}>
        <div className={'relative mx-auto overflow-hidden border border-ui-border bg-ui-panel shadow-2xl '
            + (fullscreen ? 'h-full max-w-[1500px] rounded-2xl' : 'max-w-3xl rounded-lg')}>
            <CommandSearch id={token ? id : ''} close={close}>
                {chat || fullscreen ? <div className={'flex flex-col ' + (fullscreen ? 'h-full' : 'h-[min(65dvh,36rem)]')}>
                    <div className='flex shrink-0 justify-end gap-2 border-b border-ui-border p-2'>{controls}</div>
                    <div className='min-h-0 flex-1'>
                        <AICommandShortcut isAuthenticated={token} query={query} submit={chat} fullscreen={fullscreen}
                            onSubmitted={() => setTurns(count => count + 1)} />
                    </div>
                </div> : <SearchField token={token} query={query} setQuery={setQuery} ask={() => setChat(true)} close={close}>
                    {controls}
                </SearchField>}
            </CommandSearch>
        </div>
    </div>
}
