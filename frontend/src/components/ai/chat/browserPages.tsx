import { useDock } from '../browserDock'
import { DockedPage } from './dockedPage'
import { BrowserTransition } from './browserTransition'
import { closePreview } from './previewMotion'
import { IdleTabs, BrowserHeading } from './browserHeading'
import { BrowserApproval, BrowserDownloads } from './browserControls'
import { TabActions } from './browserTabActions'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { BrowserToolbar } from './browserToolbar'
import { ResearchProgress, pageScroll, Viewport, useViewport, viewportPoint } from './browserViewport'
export { viewportPoint }
import { ExternalLink, Maximize, Minimize, X } from 'lucide-react'
import type { BrowserInput, BrowserPage, LiveBrowser } from '../workbench/liveBrowser'
type Props = { docked?: boolean, focusTab?: string, pending: boolean, browser: LiveBrowser, conversationId: string, messageId: string }
export function BrowserPages({ docked, focusTab, pending, browser, conversationId, messageId }: Props) {
    const pages = browser.pages.filter(page => page.conversationId === conversationId)
    if (!pages.length || pages.at(-1)?.assistantMessageId !== messageId) return null
    const live = pages.filter(page => page.live)
    const idle = pages.filter(page => !page.dismissed)
    return <>
        <Page docked={docked} idle={idle} focusTab={focusTab} pending={pending} key={conversationId} pages={live.length ? live : idle.length ? idle : pages.slice(-1)} send={browser.send} />
        <BrowserDownloads pages={pages} />
    </>
}
import {DockedTabs, tabKey} from './dockedTabs'
function Page({ docked, idle, focusTab, pages: original, send, pending }: { docked?: boolean, idle: BrowserPage[], focusTab?: string, pending: boolean, pages: BrowserPage[], send: LiveBrowser['send'] }) {
    const storage = 'browser-selection:' + original[0].conversationId
    const [order, setOrder] = useState<string[]>(() => {
        try { return JSON.parse(localStorage.getItem(storage + ':order') || '[]') } catch { return [] }
    })
    const rank = (item: BrowserPage) => order.includes(tabKey(item)) ? order.indexOf(tabKey(item)) : order.length
    const layout=useDock()
    const pages = [...original].sort((a,b) => rank(a) - rank(b))
    const [selected, setSelected] = useState(() => {
        try { return localStorage.getItem(storage) || '' } catch { return '' }
    })
    const select = (id: string) => {
        setSelected(id)
        try { localStorage.setItem(storage, id) } catch { /* Storage disabled. */ }
    }
    useEffect(() => { if (focusTab) select(focusTab) }, [focusTab])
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
        if (!page.url || !page.live) return
        adding.current = new Set(pages.map(tabKey))
        send(page, { type: 'new_tab', url: page.url })
    }
    const reopen = () => {
        const last = closed.at(-1)
        if (!last || !send(last, { type: 'restore' })) return
        select(tabKey(last))
        setClosed(items => items.slice(0, -1))
    }
    const [view, setView] = useState<'auto' | 'compact' | 'open' | 'add'>('auto')
    const toolbar = page.live && <BrowserToolbar startAdding={view === 'add'} onStarted={() => setView('open')} key={active} page={page} send={send} full={false}
        onAdd={() => { setView('open'); adding.current = new Set(pages.map(tabKey)) }} />
    const [notice, setNotice] = useState('')
    const [expanded, setExpanded] = useState(false)
    const dialog = useRef<HTMLDialogElement>(null)
    const screen = useRef<HTMLDivElement>(null)
    const lastMove = useRef(0)
    const { frame, live } = page
    const homepage = /^(?:[a-z0-9-]+\.)+[a-z]{2,}$/i.test(page.host) ? 'https://' + page.host + '/' : null
    const label = page.host || page.title || 'Browser'
    const action = (input: BrowserInput) => {
        if (!live || (!docked && !dialog.current?.open)) return
        setNotice(send(page, input) ? '' : 'This browser is no longer connected.')
    }
    useViewport(screen, expanded || !!docked, active, page, action)
    const expand = (full = false) => { send(page, { type: 'select' }); setWide(full); setExpanded(true); dialog.current?.showModal() }
    const header = <BrowserHeading page={page} label={label} />
    const close = () => {
        if (live) {
            if (page.restore) setClosed(items => [...items.slice(-4), { ...page, frame: undefined }])
            send(page, { type: 'close' })
        }
        const next = pages.find(item => item !== page && item.live)
        if (next) select(tabKey(next))
        else closePreview(dialog.current)
    }
    const menu = live && <TabActions close={close} duplicate={page.url ? duplicate : undefined}
        reopen={closed.length ? reopen : undefined} />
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
    const tabs = <DockedTabs {...{pages,page,send,storage,select,setOrder,setNotice}}/>
    const canHide = live && !pages.some(item => item.approval)
    const compact = canHide && !expanded && (view === 'compact' || (!pending && view === 'auto'))
    const icons = <IdleTabs pages={[...pages, ...idle.filter(item => live && !item.live && item.restore)]}
        add={live ? () => setView('add') : undefined} open={item => {
            if (!item.live && item.restore && !send(item, { type: 'restore' })) return
            select(tabKey(item)); setView('open')
        }} />
    if (!live && page.restore) return icons
    if (!docked && layout?.open && live) return null
    const surface = (
        <div ref={screen} role='application' tabIndex={0} aria-label={'Interactive page for ' + label}
            className={docked ? 'relative w-full overflow-hidden bg-ui-canvas' : 'relative mx-auto overflow-hidden rounded-lg bg-ui-canvas focus-visible:ring-2 focus-visible:ring-ui-primary'}
            style={frame && !docked ? { maxWidth: wide ? `calc((100dvh - 112px) * ${frame.width / frame.height})` : 70 * frame.width / frame.height + 'dvh' } : undefined}
            onClick={e => {
                if (!frame || !live) return
                e.currentTarget.focus()
                action({ type: 'click', ...viewportPoint(frame, e.currentTarget.getBoundingClientRect(), e.clientX, e.clientY) })
            }}
            onPointerMove={e => {
                if (!frame || !live || performance.now() - lastMove.current < 40) return
                lastMove.current = performance.now()
                action({ type: 'move', ...viewportPoint(frame, e.currentTarget.getBoundingClientRect(), e.clientX, e.clientY) })
            }}
            onKeyDown={e => {
                if (e.ctrlKey || e.metaKey || e.altKey || e.nativeEvent.isComposing || !live) return
                if (frame && ['PageDown', 'PageUp'].includes(e.key)) action(pageScroll(frame, e.key))
                else if (e.key.length === 1) action({ type: 'text', text: e.key })
                else if (['Enter', 'Backspace', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Delete'].includes(e.key)) {
                    action({ type: 'key', key: e.key })
                } else return
                e.preventDefault()
                e.stopPropagation()
            }}>
            <Viewport page={page} expanded />
        </div>
    )
    if (docked && layout) return <DockedPage layout={layout} tabs={tabs} menu={menu} toolbar={toolbar}
        onKeyDown={shortcuts} page={page} send={send} notice={notice}>{surface}</DockedPage>
    return <BrowserTransition compact={compact} tabs={icons}>
        <div onKeyDown={shortcuts} className='my-2 w-full min-w-0 max-w-lg rounded-2xl border border-ui-border bg-ui-text/5 p-2'>
            <div className='mb-2 flex min-w-0 items-center gap-1'>
                {pages.length > 1 ? tabs : header}
                {!expanded && menu}
                {!expanded && <button type='button' title='Fullscreen' aria-label='Fullscreen' className='grid size-8 shrink-0 place-items-center rounded-full text-ui-muted hover:bg-ui-canvas' onClick={() => expand(true)}><Maximize size={15} /></button>}
                {canHide && <button type='button' title='Hide preview' aria-label='Hide browser preview' onClick={() => setView('compact')}
                    className='rounded-full p-2 text-ui-muted hover:bg-ui-canvas'><X size={15} /></button>}
            </div>
            {!expanded && toolbar}
            {!expanded && <ResearchProgress pages={pages} pending={pending} />}
            <button type='button' aria-label={'Open browser preview for ' + label}
                className='relative block w-full overflow-hidden rounded-xl bg-ui-canvas focus-visible:ring-2 focus-visible:ring-ui-primary'
                onClick={() => expand()}>
                <Viewport page={page} />
            </button>
            <dialog ref={dialog} onCancel={event => { event.preventDefault(); closePreview(dialog.current) }} onClose={() => { setExpanded(false); setWide(false); setNotice('') }} aria-label={'Browser · ' + label}
                className={'motion-safe:transition-[opacity,transform,translate,scale] motion-safe:duration-200 motion-safe:ease-out motion-safe:starting:opacity-0 motion-safe:starting:translate-y-2 motion-safe:starting:scale-[.97] m-auto overflow-auto bg-ui-panel p-3 text-ui-text backdrop:bg-black/75 ' + (wide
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
                        <button type='button' aria-label='Close browser preview' title='Close preview' onClick={() => closePreview(dialog.current)}><X size={20} /></button>
                    </header>
                    {toolbar}<BrowserApproval key={page.approval?.id} page={page} send={send} />
                    {surface}
                    {notice && <p role='alert'>{notice}</p>}
                </>}
            </dialog>
        </div></BrowserTransition>
}
