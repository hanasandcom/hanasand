import { recentTime, recentActivity, type GlobalSite } from '../recentActivity'
import { browserApiBase } from '../browserSetup'
import { Globe2 } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Check, ListChecks, LoaderCircle, MoreHorizontal, Share2, Square, Trash2 } from 'lucide-react'
import { HistoryTarget } from '../HistoryTarget'
import Link from 'next/link'
import type { BrowserRunHistory } from '../types'
import { ProviderBadges } from './ProviderBadges'

export function HistoryPanel({ history, quotaStatus, embedded = false, historyReady, onDelete, onRetry, onShare }: {
    history: BrowserRunHistory[]
    quotaStatus: 'loading' | 'ready' | 'unavailable'
    embedded?: boolean
    historyReady: boolean
    onDelete: (ids?: string[]) => Promise<void>
    onRetry: () => Promise<void>
    onShare: (run: BrowserRunHistory) => Promise<string>
}) {
    const [selectionMode, setSelectionMode] = useState(false)
    const [selectedIds, setSelectedIds] = useState<string[]>([])
    const [openMenuId, setOpenMenuId] = useState('')
    const [busyId, setBusyId] = useState('')
    const [busyClear, setBusyClear] = useState(false)
    const [message, setMessage] = useState('')
    const [sites,setSites] = useState<GlobalSite[] | null>(null)
    const {personal:visibleHistory,global} = recentActivity(history, sites || [])
    const needsSites = visibleHistory.length < 5
    useEffect(() => {
        if (!needsSites || sites) return
        const controller = new AbortController()
        fetch(browserApiBase+'/browser/global-activity',{signal:controller.signal,credentials:'omit'})
            .then(async response => {
                if (!response.ok) throw Error()
                const data = await response.json()
                if (!controller.signal.aborted) setSites(Array.isArray(data.sites) ? data.sites : [])
            }).catch(()=>{if (!controller.signal.aborted) setSites([])})
        return () => controller.abort()
    },[needsSites,sites])
    const toggleSelected = (id: string) => setSelectedIds(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id])
    const runAction = async (action: () => Promise<void>, busy: string, success?: string) => {
        setBusyId(busy)
        setMessage('')
        try {
            await action()
            if (success) setMessage(success)
        } catch (error) {
            if (error instanceof Error && error.name === 'AbortError') return
            setMessage(error instanceof Error ? error.message : 'The action failed.')
        } finally {
            setBusyId('')
        }
    }

    return (
        <section className={embedded ? 'mt-4 grid min-w-0 grid-cols-1 gap-1 border-t border-ui-border pt-3' : 'grid gap-3 rounded-lg border border-ui-border bg-ui-panel p-4'}>
            <div className='flex flex-wrap items-center justify-between gap-3'>
                <div>
                    <h2 className='text-sm font-medium text-ui-muted'>Recent runs</h2>
                </div>
                <div className='flex items-center gap-1.5'>
                    {quotaStatus === 'unavailable' ? <button type='button' disabled={Boolean(busyId) || busyClear} onClick={() => void runAction(onRetry, 'retry', 'Identity session verified.')} className='rounded-md border border-ui-border px-2.5 py-1.5 text-xs font-semibold text-ui-text hover:border-ui-primary disabled:opacity-50'>Retry session</button> : null}
                    {selectionMode && selectedIds.length ? <button type='button' disabled={Boolean(busyId) || busyClear} onClick={() => void runAction(async () => { await onDelete(selectedIds); setSelectedIds([]) }, 'selected', 'Selected runs deleted.')} className='rounded-md border border-ui-border px-2.5 py-1.5 text-xs font-semibold text-ui-text hover:border-ui-primary disabled:opacity-50'>Delete selected ({selectedIds.length})</button> : null}
                    <button type='button' disabled={!visibleHistory.length || Boolean(busyId) || busyClear} onClick={() => {
                        setBusyClear(true)
                        setMessage('')
                        void onDelete(visibleHistory.map(run=>run.id)).then(() => { setSelectedIds([]); setSelectionMode(false); setMessage('Recent runs cleared.') })
                            .catch(error => setMessage(error instanceof Error ? error.message : 'Could not clear browser history.'))
                            .finally(() => setBusyClear(false))
                    }} className='rounded-md px-2 py-1 text-xs text-ui-muted hover:bg-ui-raised hover:text-ui-text disabled:opacity-40'>Clear</button>
                    <button type='button' disabled={!visibleHistory.length} onClick={() => {
                        setSelectionMode(current => !current)
                        setSelectedIds([])
                        setMessage('')
                    }} className={`grid h-8 w-8 place-items-center rounded-md text-ui-muted hover:bg-ui-raised hover:text-ui-text disabled:opacity-50 ${selectionMode ? 'border-ui-primary text-ui-primary' : ''}`} aria-label={selectionMode ? 'Done selecting runs' : 'Select runs'} title={selectionMode ? 'Done selecting' : 'Select runs'}>
                        <ListChecks className='h-4 w-4' />
                    </button>
                </div>
            </div>
            {message ? <p role='status' className='text-xs text-ui-muted'>{message}</p> : null}
            <div className='grid max-h-60 grid-cols-1 gap-0.5 overflow-y-auto'>
                {visibleHistory.map(run => (
                    <article key={run.id} className='relative flex min-w-0 items-center gap-1 rounded-lg px-1 py-1 text-xs transition hover:bg-ui-panel'>
                        {selectionMode ? <button type='button' onClick={() => toggleSelected(run.id)} className='grid h-7 w-7 shrink-0 place-items-center rounded text-ui-muted hover:text-ui-text' aria-label={`${selectedIds.includes(run.id) ? 'Deselect' : 'Select'} ${run.target}`} aria-pressed={selectedIds.includes(run.id)}>
                            {selectedIds.includes(run.id) ? <Check className='h-4 w-4 text-ui-primary' /> : <Square className='h-4 w-4' />}
                        </button> : null}
                        <Link href={`/sandbox/${run.resultId}`} className='grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-0.5 focus-visible:outline-2 focus-visible:outline-ui-primary md:grid-cols-[minmax(0,1fr)_auto_auto]'>
                            <HistoryTarget target={run.target}/>
                            <RunDetails startedAt={run.startedAt} results={run.providerResults}/>
                        </Link>
                        <RunHistoryActions
                            density='panel'
                            target={run.target}
                            disabled={Boolean(busyId) || busyClear}
                            sharing={busyId === `share-${run.id}`}
                            menuOpen={openMenuId === run.id}
                            onShare={() => { void runAction(async () => { setMessage(await onShare(run)) }, `share-${run.id}`) }}
                            onToggleMenu={() => setOpenMenuId(current => current === run.id ? '' : run.id)}
                            onDelete={() => { setOpenMenuId(''); void runAction(() => onDelete([run.id]), `delete-${run.id}`, 'Run deleted.') }}
                        />
                    </article>
                ))}
                {global.map(site => (
                    <Link key={site.host} prefetch={false} href={{pathname:'/sandbox/report',query:{site:site.host,day:site.day}}} title={'View global report for '+site.host} className='flex min-w-0 items-center gap-1 rounded-lg px-1 py-1 text-left text-sm hover:bg-ui-panel'>
                        <span className='grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-0.5 md:grid-cols-[minmax(0,1fr)_auto_auto]'>
                            <span className='min-w-0 truncate'>{site.host}</span>
                            <RunDetails startedAt={site.startedAt || site.day} results={site.providerResults}/>
                        </span>
                        <span className={`flex h-7 shrink-0 items-center pl-1 text-ui-muted ${visibleHistory.length ? 'w-[3.75rem]' : 'w-6'}`} title={'Global · '+site.total+' runs in 30 days'}><Globe2 aria-label='Global' className='size-4'/></span>
                    </Link>
                ))}
                {!visibleHistory.length && !global.length ? <div className='rounded-md border border-dashed border-ui-border p-3 text-xs text-ui-muted'>{historyReady && sites ? 'No browser runs recorded yet.' : 'Loading browser runs…'}</div> : null}
            </div>
        </section>
    )
}

function RunDetails({startedAt,results}: {startedAt: string; results: BrowserRunHistory['providerResults']}) {
    return <>
        <span className='row-span-2 inline-flex md:row-span-1'><ProviderBadges results={results}/></span>
        <time dateTime={startedAt} suppressHydrationWarning title={new Date(startedAt).toLocaleString()} className='whitespace-nowrap text-[11px] tabular-nums text-ui-muted sm:text-xs md:w-11 md:text-center'>{recentTime(startedAt)}</time>
    </>
}

export function RunHistoryActions({ target, density, disabled, sharing, menuOpen, onShare, onToggleMenu, onDelete }: {
    target: string
    density: 'dialog' | 'panel'
    disabled: boolean
    sharing: boolean
    menuOpen: boolean
    onShare: () => void
    onToggleMenu: () => void
    onDelete: () => void
}) {
    const size = density === 'panel' ? 'h-7 w-7' : 'h-8 w-8'
    const menuRef = useRef<HTMLDivElement>(null)
    useLayoutEffect(() => {
        const menu = menuRef.current
        const button = menu?.previousElementSibling
        if (!menuOpen || !menu || !(button instanceof HTMLButtonElement)) return
        menu.showPopover?.()
        const place = () => {
            const anchor = button.getBoundingClientRect()
            const bounds = button.closest('.overflow-y-auto')?.getBoundingClientRect()
            const bottom = Math.min(window.innerHeight, bounds?.bottom ?? window.innerHeight)
            const {width,height} = menu.getBoundingClientRect()
            const above = anchor.top - height - 4
            const below = anchor.bottom + 4
            const top = below + height > bottom - 6 && above >= 6 ? above : below
            menu.style.top = Math.max(6, Math.min(top, window.innerHeight - height - 6)) + 'px'
            menu.style.left = Math.max(6, Math.min(anchor.right - width, window.innerWidth - width - 6)) + 'px'
        }
        const dismiss = (event: PointerEvent) => {
            if (event.target instanceof Node && !button.contains(event.target) && !menu.contains(event.target)) onToggleMenu()
        }
        const escape = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return
            event.preventDefault()
            onToggleMenu()
            button.focus()
        }
        place()
        window.addEventListener('resize',place)
        window.addEventListener('scroll',place,true)
        document.addEventListener('pointerdown',dismiss,true)
        document.addEventListener('keydown',escape,true)
        return () => {
            window.removeEventListener('resize',place)
            window.removeEventListener('scroll',place,true)
            document.removeEventListener('pointerdown',dismiss,true)
            document.removeEventListener('keydown',escape,true)
        }
    },[menuOpen,onToggleMenu])
    return <>
        <button type='button' disabled={disabled} onClick={onShare}
            className={`grid ${size} shrink-0 place-items-center rounded text-ui-muted hover:text-ui-text disabled:opacity-50`}
            aria-label={`Share finding for ${target}`} title='Share finding'>
            {sharing ? <LoaderCircle className='h-4 w-4 animate-spin' /> : <Share2 className='h-4 w-4' />}
        </button>
        <div className='relative shrink-0'>
            <button type='button' disabled={disabled} onClick={onToggleMenu}
                className={`grid ${size} place-items-center rounded text-ui-muted hover:text-ui-text disabled:opacity-50`}
                aria-label={`More options for ${target}`} aria-expanded={menuOpen} title='More options'>
                <MoreHorizontal className='h-4 w-4' />
            </button>
            {menuOpen ? <div ref={menuRef} popover='manual' className='fixed inset-auto z-20 m-0 min-w-28 rounded-md border border-ui-border bg-ui-panel p-1 shadow-lg'>
                <button type='button' onClick={onDelete} className='flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs text-ui-text hover:bg-ui-raised'>
                    <Trash2 className='h-3.5 w-3.5' />{density === 'panel' ? ' Delete' : 'Delete'}
                </button>
            </div> : null}
        </div>
    </>
}
