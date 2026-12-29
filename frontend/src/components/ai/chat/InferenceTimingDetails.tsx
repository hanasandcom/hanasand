import { projectWaits } from '../workbench/projectTiming'
import { useId, useRef, useEffect } from 'react'
import type { InferenceTiming } from '../workbench/inferenceTiming'
import type { ProjectStartupTiming } from '@/components/vms/consoleStartupTiming'
import { ChevronDown, Clock3 } from 'lucide-react'

export function InferenceTimingDetails({ timing, project, activities }: { activities?: unknown, timing?: InferenceTiming, project?: AIConversationMessage }) {
    const panelId = useId()
    const tools = Array.isArray(activities) ? activities.filter(item =>
        Number.isFinite(item?.startedAt) && Number.isFinite(item?.endedAt)) : []
    const span = tools.length ? Math.max(...tools.map(t => t.endedAt)) - Math.min(...tools.map(t => t.startedAt)) : 0
    const listeners = useRef<AbortController | null>(null)
    useEffect(() => () => listeners.current?.abort(), [])
    if (project?.metadata?.toolState === 'running') return null
    const startup = project?.metadata?.projectStartupTiming as ProjectStartupTiming | undefined
    const hasEvents = startup && ((startup.setupPath && startup.setupPath !== 'unknown')
        || startup.lastReconnectMs !== undefined || startup.createToConsoleReadyMs !== undefined || startup.pwdVerified)
    const setup = project?.metadata?.toolDurationMs
    const submitted = project?.metadata?.submittedAt
    const start = timing?.requestedAt ?? (typeof submitted === 'string' ? Date.parse(submitted) : NaN)
    const end = project?.metadata?.projectCompletedAt
    const elapsed = project ? (typeof end === 'number' ? end : Date.parse(project.createdAt)) - start : NaN
    // Older saved tools retain their creation time, not completion. Setup
    // starts after the response, so their sum is a lower bound on elapsed time.
    const sequential = typeof setup === 'number' && Number.isFinite(setup) && setup >= 0
        ? setup + (timing?.completedMs ?? 0) : timing?.completedMs
    // Console and shell milestones already measure from submission.
    const milestones = [elapsed, sequential,
        project?.metadata?.openTerminal === true ? startup?.createToConsoleReadyMs : undefined,
        startup?.pwdVerified ? startup.createToPwdMs : undefined]
    const total = project ? Math.max(...milestones.filter((v): v is number =>
        typeof v === 'number' && Number.isFinite(v) && v >= 0)) : timing?.completedMs
    if (total === undefined || !Number.isFinite(total)) return null
    return <section className='ml-auto shrink-0 text-[11px] tabular-nums text-ui-muted'>
        <button type='button' popoverTarget={panelId} aria-label={`Request timing, ${seconds(total)}`}
            onClick={event => {
                listeners.current?.abort()
                listeners.current = new AbortController()
                positionTiming(event.currentTarget, panelId, listeners.current)
            }}
            className='flex h-7 cursor-pointer items-center gap-1.5 rounded-full border border-transparent px-1.5 py-1
                hover:border-ui-border hover:bg-ui-raised hover:text-ui-text'>
            <Clock3 size={13} aria-hidden='true' />
            <span>{seconds(total)}</span>
            <ChevronDown size={12} aria-hidden='true' />
        </button>
        <dl id={panelId} popover='auto' className='fixed inset-auto m-0 min-w-48 max-w-[calc(100vw-1rem)]
            overflow-auto rounded-xl border border-ui-border bg-ui-panel p-3 text-ui-muted shadow-lg
            [&:popover-open]:grid grid-cols-[1fr_auto] gap-x-5 gap-y-1'>
            {project ? <>
                <ProjectPhases start={start} trace={project.metadata?.projectTrace} end={end} response={timing?.completedMs} total={total}
                    shell={startup?.pwdVerified ? startup.createToPwdMs : undefined} />
                <TimingRow label='Total' value={total} strong />
                {hasEvents && <dt className='col-span-2 mt-1 border-t border-ui-border pt-2 font-medium'>Events</dt>}
                {startup?.setupPath && startup.setupPath !== 'unknown' && <><dt>Start</dt><dd className='text-right'>{startup.setupPath}</dd></>}
                {typeof startup?.lastReconnectMs === 'number' && Number.isFinite(startup.lastReconnectMs)
                    && startup.lastReconnectMs >= 0 && <>
                    <dt>{(startup.reconnectCount ?? 0) > 1 ? 'Last reconnect' : 'Reconnect'}</dt>
                    <dd className='text-right'>{startup.lastReconnectMs < 1000
                        ? `${startup.lastReconnectMs}ms` : `${startup.lastReconnectMs / 1000}s`}</dd>
                </>}
                {startup?.createToConsoleReadyMs !== undefined && <TimingRow label='Console ready' value={startup.createToConsoleReadyMs} milestone />}
                {startup?.pwdVerified && <TimingRow label='pwd returned' value={startup.createToPwdMs} milestone />}
            </> : <>
                <TimingRow label='Files retrieved' value={timing?.attachmentRetrievalMs} />
                <TimingRow label='File extraction' value={timing?.attachmentExtractionMs} />
                <TimingRow label='Queue' value={timing?.queueMs} />
                <TimingRow label='First token' value={timing?.firstTokenMs} />
                {span > 0 && <TimingRow label='Tool span' value={span} />}
                <TimingRow label='Model' value={timing?.modelMs} />
                <TimingRow label='Total' value={total} strong />
            </>}
        </dl>
    </section>
}

function ProjectPhases({ response, shell, total, trace, start, end }: {
    response?: number, shell?: number, total: number, trace?: unknown, start: number, end?: unknown
}) {
    if (response === undefined || !Number.isFinite(response) || response < 0 || response > total) return null
    // Round the boundaries once so displayed intervals sum to the displayed total.
    const responseEnd = Math.round(response / 100)
    const finish = Math.round(total / 100)
    const verified = shell !== undefined && shell >= response && shell <= total
    const boundary = verified ? shell : response
    const split = Math.round(boundary / 100)
    const origin = Number.isFinite(start) ? start : typeof end === 'number' ? end - total : NaN
    const waits = typeof end === 'number' ? projectWaits(trace, origin + boundary, end) : []
    if (typeof end === 'number' && waits.length && origin + total > end) waits.push(['Terminal wait', origin + total - end])
    let elapsed = boundary
    let previous = split
    const rows = waits.map(([label, duration]) => {
        elapsed += duration
        const next = Math.round(elapsed / 100)
        const value = (next - previous) * 100
        previous = next
        return value > 0 ? <TimingRow key={label} label={label} value={value} /> : null
    })
    return <>
        <TimingRow label='Response' value={responseEnd * 100} />
        {verified && <TimingRow label='Shell startup' value={(split - responseEnd) * 100} />}
        {waits.length ? rows : finish > split && <TimingRow label={verified ? 'Remaining setup' : 'Project setup'} value={(finish - split) * 100} />}
    </>
}

function positionTiming(button: HTMLButtonElement, id: string, controller: AbortController) {
    requestAnimationFrame(() => {
        const panel = document.getElementById(id)
        if (controller.signal.aborted || !panel?.matches(':popover-open')) return
        const position = () => {
            const rect = button.getBoundingClientRect()
            const below = window.innerHeight - rect.bottom - 12
            const above = rect.top - 12
            const flip = below < panel.scrollHeight + 2 && above > below
            panel.style.maxHeight = Math.max(0, flip ? above : below) + 'px'
            panel.style.top = (flip ? rect.top - panel.offsetHeight - 4 : rect.bottom + 4) + 'px'
            panel.style.left = Math.max(8, rect.right - panel.offsetWidth) + 'px'
        }
        position()
        window.addEventListener('resize', position, { signal: controller.signal })
        window.addEventListener('scroll', position, { signal: controller.signal, capture: true })
        panel.addEventListener('beforetoggle', () => controller.abort(), { once: true })
    })
}

function TimingRow({ label, value, strong = false, milestone = false }: { milestone?: boolean, label: string, value?: number, strong?: boolean }) {
    return <>
        <dt className={strong ? 'font-semibold text-ui-text' : ''}>{label}</dt>
        <dd className={strong ? 'text-right font-semibold text-ui-text' : 'text-right'}>{milestone && 'at '}{seconds(value)}</dd>
    </>
}

function seconds(value?: number) {
    return value === undefined ? '—' : `${(Math.round(value / 100) / 10).toFixed(1)}s`
}
