import { useEffect, useRef, useState } from 'react'
import { Globe2, MousePointer2, X } from 'lucide-react'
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

function Viewport({ page }: { page: BrowserPage }) {
    const { frame, cursor } = page
    if (!frame) return <span className='grid aspect-video place-items-center'>{page.live ? 'Opening page…' : 'Page closed'}</span>
    return <>
        <img src={'data:image/jpeg;base64,' + frame.image} alt={'Browser preview of ' + page.host}
            className='pointer-events-none block h-auto w-full' draggable={false} />
        {cursor && <span className='pointer-events-none absolute' aria-label={cursor.source === 'ai' ? 'AI pointer' : 'User pointer'}
            style={{ left: cursor.x / frame.width * 100 + '%', top: cursor.y / frame.height * 100 + '%' }}>
            {cursor.clicked && <span key={page.lastUpdate}
                className='absolute -left-2 -top-2 h-4 w-4 rounded-full bg-sky-400/70 motion-safe:animate-ping' />}
            <MousePointer2 size={18} strokeWidth={1.6} className={'-translate-x-0.5 -translate-y-0.5 text-white drop-shadow-md '
                + (cursor.source === 'ai' ? 'fill-sky-600' : 'fill-black')} />
        </span>}
    </>
}

function Page({ page, send }: { page: BrowserPage, send: LiveBrowser['send'] }) {
    const [notice, setNotice] = useState('')
    const [expanded, setExpanded] = useState(false)
    const dialog = useRef<HTMLDialogElement>(null)
    const screen = useRef<HTMLDivElement>(null)
    const lastMove = useRef(0)
    const { frame, live } = page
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
    return <>
        <button type='button' aria-label={'Open browser preview for ' + label}
            className={'w-full max-w-[324px] rounded-2xl border border-ui-border bg-ui-text/10 p-2.5 text-ui-text '
                + 'transition hover:bg-ui-text/15 focus-visible:ring-2 focus-visible:ring-ui-primary'}
            onClick={() => { setExpanded(true); dialog.current?.showModal() }}>
            <span className='mb-2.5 flex items-center gap-3 px-1'>{header}</span>
            <span className='relative block overflow-hidden rounded-xl bg-ui-canvas'><Viewport page={page} /></span>
        </button>
        <dialog ref={dialog} onClose={() => { setExpanded(false); setNotice('') }} aria-label={'Browser · ' + label}
            className='m-auto max-h-[96dvh] w-[95vw] max-w-6xl overflow-auto rounded-2xl bg-ui-panel p-3 text-ui-text backdrop:bg-black/75'>
            {expanded && <>
                <header className='mb-3 flex items-center gap-3'>{header}
                    <button aria-label='Close browser preview' onClick={() => dialog.current?.close()}><X size={20} /></button>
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
                    <Viewport page={page} />
                </div>
                {notice && <p role='alert'>{notice}</p>}
            </>}
        </dialog>
    </>
}
