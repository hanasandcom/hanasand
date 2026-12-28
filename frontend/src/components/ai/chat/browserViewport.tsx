import { useEffect, useEffectEvent, type RefObject } from 'react'
import { BrowserPointer } from './browserPointer'
import type { BrowserInput, BrowserPage } from '../workbench/liveBrowser'

export function viewportPoint(frame: { width: number, height: number }, rect: DOMRect, x: number, y: number) {
    return {
        x: Math.max(0, Math.min(frame.width - 1, Math.floor((x - rect.left) * frame.width / rect.width))),
        y: Math.max(0, Math.min(frame.height - 1, Math.floor((y - rect.top) * frame.height / rect.height))),
    }
}

export function Viewport({ page, expanded = false }: { page: BrowserPage, expanded?: boolean }) {
    const { frame, cursor } = page
    if (!frame) return <span className='grid aspect-video place-items-center'>{page.live ? 'Opening page…' : 'Page closed'}</span>
    return <>
        <img src={'data:image/jpeg;base64,' + frame.image} alt={'Browser preview of ' + page.host}
            className='pointer-events-none block h-auto w-full' draggable={false} />
        {(page.paused || (expanded && page.activity) || page.approval) && <span role='status'
            className='pointer-events-none absolute bottom-2 left-2 max-w-[90%] truncate rounded-full bg-black/80 px-2.5 py-1 text-xs text-white'>
            {page.paused ? 'AI paused' : page.approval ? 'Awaiting approval' : page.activity}
        </span>}
        {cursor && <BrowserPointer cursor={cursor} frame={frame} expanded={expanded} timestamp={page.lastUpdate} />}
    </>
}

export function useViewport(screen: RefObject<HTMLDivElement | null>, expanded: boolean,
    active: string, { frame, live }: BrowserPage, action: (input: BrowserInput) => void) {
    useEffect(() => { if (expanded) screen.current?.focus({ preventScroll: true }) }, [expanded, active, screen])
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
            if (Math.abs(pending) >= 1) timer = window.requestAnimationFrame(flush)
        }
        const scroll = (event: WheelEvent) => {
            event.preventDefault()
            event.stopPropagation()
            const rect = element.getBoundingClientRect()
            if (!rect.height || !rect.width) return
            point = viewportPoint({ width, height }, rect, event.clientX, event.clientY)
            const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1
            if (pending * event.deltaY < 0) pending = 0
            pending = Math.max(-3200, Math.min(3200, pending + event.deltaY * unit * height / rect.height))
            if (timer === undefined) timer = window.requestAnimationFrame(flush)
        }
        element.addEventListener('wheel', scroll, { passive: false })
        return () => {
            if (timer !== undefined) window.cancelAnimationFrame(timer)
            element.removeEventListener('wheel', scroll)
        }
    }, [expanded, width, height, live, active, screen])
}

export function ResearchProgress({ pages }: { pages: BrowserPage[] }) {
    const events = pages.flatMap(page => page.timeline || [])
    const active = pages.filter(item => item.live && item.activity && !item.paused)
    if (!events.length) return null
    return <details className='mb-2 px-2 text-xs text-ui-muted'>
        <summary className='cursor-pointer truncate py-1 hover:text-ui-text'>
            <span role='status'>{active.length ? active[0].activity : 'Research history'} · {events.length} steps</span>
        </summary>
        <ol className='max-h-40 space-y-2 overflow-auto border-l border-ui-border py-2 pl-3'>
            {events.map((event, i) => <li key={i}>{event}</li>)}
        </ol>
    </details>
}

export function pageScroll(frame: NonNullable<BrowserPage['frame']>, key: string): BrowserInput {
    return { type: 'scroll', x: Math.floor(frame.width / 2), y: Math.floor(frame.height / 2),
        deltaY: Math.round(frame.height * 0.85) * (key === 'PageDown' ? 1 : -1) }
}
