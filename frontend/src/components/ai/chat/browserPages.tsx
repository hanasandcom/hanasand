import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { BrowserToolbar } from './browserToolbar'
import { BrowserPointer } from './browserPointer'
import { ExternalLink, Globe2, Minimize2, X } from 'lucide-react'
import type { BrowserInput, BrowserPage, LiveBrowser } from '../workbench/liveBrowser'

type Props = { browser: LiveBrowser, conversationId: string, messageId: string }

export function BrowserPages({ browser, conversationId, messageId }: Props) {
    const pages = browser.pages.filter(page => page.conversationId === conversationId && page.assistantMessageId === messageId)
    if (!pages.length) return null
    const live = pages.filter(page => page.live)
    return <Page key={messageId} pages={live.length ? live : pages} send={browser.send} />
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

const tabKey = (page: BrowserPage) => JSON.stringify([page.toolId, page.browserId])

function Page({ pages, send }: { pages: BrowserPage[], send: LiveBrowser['send'] }) {
    const storage = 'browser-selection:' + pages[0].assistantMessageId
    const [selected, setSelected] = useState(() => {
        try { return sessionStorage.getItem(storage) || '' } catch { return '' }
    })
    const select = (id: string) => {
        setSelected(id)
        try { sessionStorage.setItem(storage, id) } catch { /* Storage disabled. */ }
    }
    const page = pages.find(item => tabKey(item) === selected) ?? pages.find(item => item.live) ?? pages[0]
    const active = tabKey(page)
    const adding = useRef<Set<string> | null>(null)
    const ids = JSON.stringify(pages.map(tabKey))
    useEffect(() => {
        if (!adding.current) return
        const added = (JSON.parse(ids) as string[]).find(id => !adding.current?.has(id))
        if (added) { select(added); adding.current = null }
    }, [ids, storage])
    const toolbar = page.live && <BrowserToolbar key={active} page={page} send={send} full={pages.length >= 5}
        onAdd={() => { adding.current = new Set(pages.map(tabKey)) }} />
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
    const wheel = useEffectEvent((input: BrowserInput) => action(input))
    const width = frame?.width, height = frame?.height
    useEffect(() => {
        const element = screen.current
        if (!expanded || !element || !width || !height || !live) return
        let timer: number | undefined, pending = 0, point = { x: 0, y: 0 }
        const flush = () => {
            timer = undefined
            const deltaY = Math.max(-1600, Math.min(1600, Math.round(pending)))
            pending -= deltaY
            if (deltaY) wheel({ type: 'scroll', ...point, deltaY })
            if (Math.abs(pending) >= 1) timer = window.setTimeout(flush, 32)
        }
        const scroll = (event: WheelEvent) => {
            event.preventDefault()
            event.stopPropagation()
            const rect = element.getBoundingClientRect()
            if (!rect.height || !rect.width) return
            point = viewportPoint({ width, height }, rect, event.clientX, event.clientY)
            const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1
            pending += event.deltaY * unit * height / rect.height
            if (timer === undefined) timer = window.setTimeout(flush, 24)
        }
        element.addEventListener('wheel', scroll, { passive: false })
        return () => {
            window.clearTimeout(timer)
            element.removeEventListener('wheel', scroll)
        }
    }, [expanded, width, height, live, active])
    const header = <>
        {page.favicon ? <img src={page.favicon} width={19} height={19} alt='' /> : <Globe2 size={19} className='shrink-0' />}
        <span className='min-w-0 flex-1 text-left'>
            <span className='block truncate text-[13px] font-medium'>{page.title || label}</span>
            <span className='block truncate text-xs text-ui-muted'>{label}{live ? '' : ' · Closed'}</span>
        </span>
    </>
    const close = () => {
        if (live) send(page, { type: 'close' })
        const next = pages.find(item => item !== page && item.live)
        if (next) select(tabKey(next))
        else dialog.current?.close()
    }
    const tabs = <div role='group' aria-label='Browser tabs' className='flex min-w-0 flex-1 gap-1 overflow-x-auto'>
        {pages.map(item => <button key={tabKey(item)} type='button' aria-pressed={item === page}
            title={item.title || item.host} onClick={() => { select(tabKey(item)); setNotice('') }}
            className={'flex min-w-24 max-w-48 shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-xs '
                + (item === page ? 'bg-ui-text/10 text-ui-text' : 'text-ui-muted hover:bg-ui-text/5')}>
            {item.favicon ? <img src={item.favicon} width={15} height={15} alt='' /> : <Globe2 size={15} />}
            <span className='truncate'>{item.host.replace(/^www\./, '')}{item.live ? '' : ' · Closed'}</span>
        </button>)}
    </div>
    return <div className='my-3 w-full max-w-lg rounded-2xl border border-ui-border bg-ui-text/5 p-2'>
        <div className='mb-2 flex items-center gap-2'>
            {pages.length > 1 ? tabs : header}
            {live && <button type='button' title='Close tab' aria-label={'Close tab for ' + label} onClick={close}
                className='rounded-full p-2 text-ui-muted hover:bg-ui-canvas'><X size={15} /></button>}
        </div>
        {!expanded && toolbar}
        <button type='button' aria-label={'Open browser preview for ' + label}
            className='relative block w-full overflow-hidden rounded-xl bg-ui-canvas focus-visible:ring-2 focus-visible:ring-ui-primary'
            onClick={() => { setExpanded(true); dialog.current?.showModal() }}>
            <Viewport page={page} />
        </button>
        <dialog ref={dialog} onClose={() => { setExpanded(false); setNotice('') }} aria-label={'Browser · ' + label}
            className='m-auto max-h-[96dvh] w-[95vw] max-w-6xl overflow-auto rounded-2xl bg-ui-panel p-3 text-ui-text backdrop:bg-black/75'>
            {expanded && <>
                <header className='mb-3 flex items-center gap-3'>{pages.length > 1 ? tabs : header}
                    {homepage && <a href={homepage} target='_blank' rel='noopener noreferrer'
                        aria-label={'Open homepage of ' + label} title={'Open ' + label + ' in a new tab'}
                        className='rounded-full p-2 text-ui-muted hover:bg-ui-canvas hover:text-ui-text'>
                        <ExternalLink size={17} />
                    </a>}
                    {(live || pages.length > 1) && <button aria-label='Minimize browser' title='Minimize' onClick={() => dialog.current?.close()}>
                        <Minimize2 size={17} />
                    </button>}
                    <button aria-label='Close browser preview' title='Close tab' onClick={close}><X size={20} /></button>
                </header>
                {toolbar}
                <div ref={screen} role='application' tabIndex={0} aria-label={'Interactive page for ' + label}
                    className='relative mx-auto overflow-hidden rounded-lg bg-ui-canvas focus-visible:ring-2 focus-visible:ring-ui-primary'
                    style={frame ? { maxWidth: 70 * frame.width / frame.height + 'dvh' } : undefined}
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
