import { useEffect, useRef, useState } from 'react'
import { BrowserPointer } from './browserPointer'
import { ExternalLink, Globe2, Minimize2, X } from 'lucide-react'
import type { BrowserInput, BrowserPage, LiveBrowser } from '../workbench/liveBrowser'

type Props = { browser: LiveBrowser, conversationId: string, messageId: string }

export function BrowserPages({ browser, conversationId, messageId }: Props) {
    const pages = browser.pages.filter(page => page.conversationId === conversationId && page.assistantMessageId === messageId)
    if (!pages.length) return null
    return <div className='my-3 flex flex-wrap gap-3'>
        {pages.map(page => <Page key={page.toolId + ':' + page.browserId} page={page} send={browser.send} />)}
    </div>
}

export function viewportPoint(frame: { width: number, height: number }, rect: DOMRect, x: number, y: number) {
    return {
        x: Math.max(0, Math.min(frame.width - 1, Math.floor((x - rect.left) * frame.width / rect.width))),
        y: Math.max(0, Math.min(frame.height - 1, Math.floor((y - rect.top) * frame.height / rect.height))),
    }
}

function Viewport({ page, expanded = false }: { page: BrowserPage, expanded?: boolean }) {
    const { frame, cursor } = page
    if (!frame) return <span className='grid aspect-video place-items-center'>{page.live ? 'Opening page…' : 'Page closed'}</span>
    return <>
        <img src={'data:image/jpeg;base64,' + frame.image} alt={'Browser preview of ' + page.host}
            className='pointer-events-none block h-auto w-full' draggable={false} />
        {cursor && <BrowserPointer cursor={cursor} frame={frame} expanded={expanded} timestamp={page.lastUpdate} />}
    </>
}

function Page({ page, send }: { page: BrowserPage, send: LiveBrowser['send'] }) {
    const [notice, setNotice] = useState('')
    const [expanded, setExpanded] = useState(false)
    const dialog = useRef<HTMLDialogElement>(null)
    const screen = useRef<HTMLDivElement>(null)
    const lastMove = useRef(0)
    const { frame, live } = page
    const homepage = /^(?:[a-z0-9-]+\.)+[a-z]{2,}$/i.test(page.host) ? 'https://' + page.host + '/' : null
    const label = page.host || page.title || 'Browser'
    const action = (input: BrowserInput) => {
        if (!live || !dialog.current?.open) return
        setNotice(send(page, input) ? '' : 'This browser is no longer connected.')
    }
    useEffect(() => {
        const element = screen.current
        if (!expanded || !element || !frame || !live) return
        const scroll = (event: WheelEvent) => {
            event.preventDefault()
            const point = viewportPoint(frame, element.getBoundingClientRect(), event.clientX, event.clientY)
            send(page, { type: 'scroll', ...point, deltaY: Math.max(-1000, Math.min(1000, Math.round(event.deltaY))) })
        }
        element.addEventListener('wheel', scroll, { passive: false })
        return () => element.removeEventListener('wheel', scroll)
    }, [expanded, frame, live, page, send])
    const header = <>
        {page.favicon ? <img src={page.favicon} width={19} height={19} alt='' /> : <Globe2 size={19} className='shrink-0' />}
        <span className='min-w-0 flex-1 text-left'>
            <span className='block truncate text-[13px] font-medium'>{page.title || label}</span>
            <span className='block truncate text-xs text-ui-muted'>{label}{live ? '' : ' · Closed'}</span>
        </span>
    </>
    const close = () => {
        if (live) send(page, { type: 'close' })
        dialog.current?.close()
    }
    return <div className='relative w-full max-w-[324px]'>
        {live && <button type='button' title='Close tab' aria-label={'Close tab for ' + label} onClick={close}
            className='absolute right-2 top-2 z-10 rounded-full p-2 text-ui-muted hover:bg-ui-canvas'><X size={15} /></button>}
        <button type='button' aria-label={'Open browser preview for ' + label}
            className={'w-full max-w-[324px] rounded-2xl border border-ui-border bg-ui-text/10 p-2.5 text-ui-text '
                + 'transition hover:bg-ui-text/15 focus-visible:ring-2 focus-visible:ring-ui-primary'}
            onClick={() => { setExpanded(true); dialog.current?.showModal() }}>
            <span className='mb-2.5 flex items-center gap-3 pl-1 pr-9'>{header}</span>
            <span className='relative block overflow-hidden rounded-xl bg-ui-canvas'><Viewport page={page} /></span>
        </button>
        <dialog ref={dialog} onClose={() => { setExpanded(false); setNotice('') }} aria-label={'Browser · ' + label}
            className='m-auto max-h-[96dvh] w-[95vw] max-w-6xl overflow-auto rounded-2xl bg-ui-panel p-3 text-ui-text backdrop:bg-black/75'>
            {expanded && <>
                <header className='mb-3 flex items-center gap-3'>{header}
                    {homepage && <a href={homepage} target='_blank' rel='noopener noreferrer'
                        aria-label={'Open homepage of ' + label} title={'Open ' + label + ' in a new tab'}
                        className='rounded-full p-2 text-ui-muted hover:bg-ui-canvas hover:text-ui-text'>
                        <ExternalLink size={17} />
                    </a>}
                    {live && <button aria-label='Minimize browser' title='Minimize' onClick={() => dialog.current?.close()}>
                        <Minimize2 size={17} />
                    </button>}
                    <button aria-label='Close browser preview' title='Close tab' onClick={close}><X size={20} /></button>
                </header>
                <div ref={screen} role='application' tabIndex={0} aria-label={'Interactive page for ' + label}
                    className='relative mx-auto overflow-hidden rounded-lg bg-ui-canvas focus-visible:ring-2 focus-visible:ring-ui-primary'
                    style={frame ? { maxWidth: 78 * frame.width / frame.height + 'dvh' } : undefined}
                    onClick={e => {
                        if (!frame || !live) return
                        e.currentTarget.focus()
                        action({ type: 'click', ...viewportPoint(frame, e.currentTarget.getBoundingClientRect(), e.clientX, e.clientY) })
                    }}
                    onPointerMove={e => {
                        if (!frame || !live || performance.now() - lastMove.current < 100) return
                        lastMove.current = performance.now()
                        action({ type: 'move', ...viewportPoint(frame, e.currentTarget.getBoundingClientRect(), e.clientX, e.clientY) })
                    }}
                    onKeyDown={e => {
                        if (e.ctrlKey || e.metaKey || e.altKey || e.nativeEvent.isComposing || !live) return
                        if (e.key.length === 1) action({ type: 'text', text: e.key })
                        else if (['Enter', 'Backspace', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Delete'].includes(e.key)) {
                            action({ type: 'key', key: e.key })
                        } else return
                        e.preventDefault()
                        e.stopPropagation()
                    }}>
                    <Viewport page={page} expanded />
                </div>
                {notice && <p role='alert'>{notice}</p>}
            </>}
        </dialog>
    </div>
}
