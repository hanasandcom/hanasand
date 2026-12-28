import { TabActions, reorder } from './browserTabActions'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { BrowserToolbar } from './browserToolbar'
import { BrowserPointer } from './browserPointer'
import { ExternalLink, Globe2, Maximize, Minimize, Minimize2, RotateCcw, X } from 'lucide-react'
import type { BrowserInput, BrowserPage, LiveBrowser } from '../workbench/liveBrowser'

type Props = { browser: LiveBrowser, conversationId: string, messageId: string }

export function BrowserPages({ browser, conversationId, messageId }: Props) {
    const pages = browser.pages.filter(page => page.conversationId === conversationId && page.assistantMessageId === messageId)
    if (!pages.length) return null
    const live = pages.filter(page => page.live)
    return <Page key={messageId} pages={live.length ? live : pages.filter(page => !page.dismissed).length ? pages.filter(page => !page.dismissed) : pages.slice(-1)} send={browser.send} />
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

function Page({ pages: original, send }: { pages: BrowserPage[], send: LiveBrowser['send'] }) {
    const storage = 'browser-selection:' + original[0].assistantMessageId
    const [order, setOrder] = useState<string[]>(() => {
        try { return JSON.parse(sessionStorage.getItem(storage + ':order') || '[]') } catch { return [] }
    })
    const rank = (item: BrowserPage) => order.includes(tabKey(item)) ? order.indexOf(tabKey(item)) : order.length
    const pages = [...original].sort((a,b) => rank(a) - rank(b))
    const drag = useRef('')
    const [selected, setSelected] = useState(() => {
        try { return sessionStorage.getItem(storage) || '' } catch { return '' }
    })
    const select = (id: string) => {
        setSelected(id)
        try { sessionStorage.setItem(storage, id) } catch { /* Storage disabled. */ }
    }
    const page = pages.find(item => tabKey(item) === selected) ?? pages.find(item => item.live) ?? pages[0]
    const active = tabKey(page)
    const [wide, setWide] = useState(false)
    const [closed, setClosed] = useState<BrowserPage[]>([])
    const announce = useEffectEvent(() => { if (page.live) send(page, { type: 'select' }) })
    useEffect(() => { announce() }, [active, page.live, send])
    const adding = useRef<Set<string> | null>(null)
    const ids = JSON.stringify(pages.map(tabKey))
    useEffect(() => {
        if (!adding.current) return
        const added = (JSON.parse(ids) as string[]).find(id => !adding.current?.has(id))
        if (added) { select(added); adding.current = null }
    }, [ids, storage])
    const duplicate = () => {
        if (!page.url || !page.live || pages.length >= 5) return
        adding.current = new Set(pages.map(tabKey))
        send(page, { type: 'new_tab', url: page.url })
    }
    const reopen = () => {
        const last = closed.at(-1)
        if (!last || !send(last, { type: 'restore' })) return
        select(tabKey(last))
        setClosed(items => items.slice(0, -1))
    }
    const menu = pages.length < 5 && page.live && <TabActions duplicate={page.url ? duplicate : undefined}
        reopen={closed.length ? reopen : undefined} />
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
    useEffect(() => { if (expanded) screen.current?.focus({ preventScroll: true }) }, [expanded, active])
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
            if (Math.abs(pending) >= 1) timer = window.setTimeout(flush, 16)
        }
        const scroll = (event: WheelEvent) => {
            event.preventDefault()
            event.stopPropagation()
            const rect = element.getBoundingClientRect()
            if (!rect.height || !rect.width) return
            point = viewportPoint({ width, height }, rect, event.clientX, event.clientY)
            const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1
            pending += event.deltaY * unit * height / rect.height
            if (timer === undefined) timer = window.setTimeout(flush, 12)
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
        if (live) {
            if (page.restore) setClosed(items => [...items.slice(-4), { ...page, frame: undefined }])
            send(page, { type: 'close' })
        }
        const next = pages.find(item => item !== page && item.live)
        if (next) select(tabKey(next))
        else dialog.current?.close()
    }
    const shortcuts = (event: React.KeyboardEvent<HTMLDivElement>) => {
        if (!event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return
        const root = dialog.current?.open ? dialog.current : event.currentTarget
        switch (event.code) {
            case 'KeyT':
                if (event.shiftKey) reopen()
                else root.querySelector<HTMLButtonElement>('button[aria-label="New tab"]')?.click()
                break
            case 'KeyL': root.querySelector('input')?.focus(); break
            case 'KeyW': close(); break
            case 'KeyD': duplicate(); break
            case 'ArrowLeft': case 'ArrowRight':
                select(tabKey(pages[(pages.indexOf(page) + (event.code === 'ArrowLeft' ? -1 : 1) + pages.length) % pages.length]))
                break
            default: return
        }
        event.preventDefault()
        event.stopPropagation()
    }
    const tabs = <div role='group' aria-label='Browser tabs' className='flex min-w-0 flex-1 gap-1 overflow-x-auto'>
        {pages.map(item => <button key={tabKey(item)} type='button' aria-pressed={item === page}
            draggable onDragStart={event => {
                drag.current = tabKey(item)
                event.dataTransfer.setData('text/plain', item.host)
            }} onDragEnd={() => { drag.current = '' }} onDragOver={event => event.preventDefault()}
            onDrop={event => {
                event.preventDefault()
                const next = reorder(pages.map(tabKey), drag.current, tabKey(item))
                setOrder(next)
                try { sessionStorage.setItem(storage + ':order', JSON.stringify(next)) } catch { /* Private browsing. */ }
            }}
            title={item.title || item.host} onClick={() => { send(item, { type: 'select' }); select(tabKey(item)); setNotice('') }}
            className={'flex min-w-24 max-w-48 shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-xs '
                + (item === page ? 'bg-ui-text/10 text-ui-text' : 'text-ui-muted hover:bg-ui-text/5')}>
            {item.favicon ? <img src={item.favicon} width={15} height={15} alt='' /> : <Globe2 size={15} />}
            <span className='truncate'>{item.host.replace(/^www\./, '')}{item.live ? '' : ' · Closed'}</span>
        </button>)}
    </div>
    if (!live && page.restore) return <button type='button' onClick={() => send(page, { type: 'restore' })}
        className='my-2 flex items-center gap-2 rounded-xl bg-ui-text/5 px-3 py-2 text-xs text-ui-muted hover:text-ui-text'>
        <RotateCcw size={14} />Reopen {label}
    </button>
    return <div onKeyDown={shortcuts} className='my-3 w-full max-w-lg rounded-2xl border border-ui-border bg-ui-text/5 p-2'>
        <div className='mb-2 flex items-center gap-2'>
            {pages.length > 1 ? tabs : header}
            {!expanded && menu}
            {live && <button type='button' title='Close tab' aria-label={'Close tab for ' + label} onClick={close}
                className='rounded-full p-2 text-ui-muted hover:bg-ui-canvas'><X size={15} /></button>}
        </div>
        {!expanded && toolbar}
        <button type='button' aria-label={'Open browser preview for ' + label}
            className='relative block w-full overflow-hidden rounded-xl bg-ui-canvas focus-visible:ring-2 focus-visible:ring-ui-primary'
            onClick={() => { send(page, { type: 'select' }); setExpanded(true); dialog.current?.showModal() }}>
            <Viewport page={page} />
        </button>
        <dialog ref={dialog} onClose={() => { setExpanded(false); setWide(false); setNotice('') }} aria-label={'Browser · ' + label}
            className={'m-auto overflow-auto bg-ui-panel p-3 text-ui-text backdrop:bg-black/75 ' + (wide
                ? 'h-dvh max-h-dvh w-screen max-w-none' : 'max-h-[96dvh] w-[95vw] max-w-6xl rounded-2xl')}>
            {expanded && <>
                <header className='mb-3 flex items-center gap-3'>{pages.length > 1 ? tabs : header}
                    {menu}
                    <button type='button' aria-label={wide ? 'Exit fullscreen' : 'Fullscreen'} title={wide ? 'Exit fullscreen' : 'Fullscreen'}
                        onClick={() => setWide(value => !value)}>{wide ? <Minimize size={17} /> : <Maximize size={17} />}</button>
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
                    style={frame ? { maxWidth: wide ? `calc((100dvh - 112px) * ${frame.width / frame.height})` : 70 * frame.width / frame.height + 'dvh' } : undefined}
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
