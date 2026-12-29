import type { InferenceTiming } from '../workbench/inferenceTiming'
import type { ProjectStartupTiming } from '@/components/vms/consoleStartupTiming'
import { ChevronDown, Clock3 } from 'lucide-react'

export function InferenceTimingDetails({ timing, project }: { timing?: InferenceTiming, project?: AIConversationMessage }) {
    if (project?.metadata?.toolState === 'running') return null
    const startup = project?.metadata?.projectStartupTiming as ProjectStartupTiming | undefined
    const setup = project?.metadata?.toolDurationMs
    const submitted = project?.metadata?.submittedAt
    const start = timing?.requestedAt ?? (typeof submitted === 'string' ? Date.parse(submitted) : NaN)
    const end = project?.metadata?.projectCompletedAt
    const elapsed = project ? (typeof end === 'number' ? end : Date.parse(project.createdAt)) - start : NaN
    // Readiness and shell probes overlap setup. Only include automatic startup milestones.
    const milestones = [elapsed, setup, timing?.completedMs,
        project?.metadata?.openTerminal === true ? startup?.createToConsoleReadyMs : undefined,
        startup?.pwdVerified ? startup.createToPwdMs : undefined]
    const total = project ? Math.max(...milestones.filter((v): v is number =>
        typeof v === 'number' && Number.isFinite(v) && v >= 0)) : timing?.completedMs
    if (total === undefined || !Number.isFinite(total)) return null
    return <details aria-label={project ? 'Request timing' : 'Inference timing'} className='ml-auto w-fit shrink-0 text-[11px] open:basis-full tabular-nums text-ui-muted'>
        <summary className='ml-auto flex h-7 w-fit cursor-pointer list-none items-center gap-1.5 rounded-full border border-transparent px-1.5 py-1 hover:border-ui-border hover:bg-ui-raised hover:text-ui-text [&::-webkit-details-marker]:hidden'>
            <Clock3 size={13} aria-hidden='true' />
            <span>{seconds(total)}</span>
            <ChevronDown size={12} aria-hidden='true' />
        </summary>
        <dl className='mt-1 ml-auto grid w-fit min-w-48 grid-cols-[1fr_auto] gap-x-5 gap-y-1 rounded-xl border border-ui-border bg-ui-panel p-3 shadow-lg'>
            {project ? <>
                <TimingRow label='Response' value={timing?.completedMs} />
                {typeof setup === 'number' && <TimingRow label='Setup' value={setup} />}
                {startup?.setupPath && startup.setupPath !== 'unknown' && <><dt>Start</dt><dd className='text-right'>{startup.setupPath}</dd></>}
                {!!startup?.reconnectCount && <><dt>Reconnects</dt><dd className='text-right'>{startup.reconnectCount}</dd></>}
                {startup?.lastReconnectMs !== undefined && <TimingRow label='Last reconnect' value={startup.lastReconnectMs} />}
                {startup?.createToConsoleReadyMs !== undefined && <TimingRow label='Console ready' value={startup.createToConsoleReadyMs} milestone />}
                {startup?.pwdVerified && <TimingRow label='pwd returned' value={startup.createToPwdMs} milestone />}
            </> : <>
                <TimingRow label='Files retrieved' value={timing?.attachmentRetrievalMs} />
                <TimingRow label='File extraction' value={timing?.attachmentExtractionMs} />
                <TimingRow label='Queue' value={timing?.queueMs} />
                <TimingRow label='First token' value={timing?.firstTokenMs} />
                <TimingRow label='Model' value={timing?.modelMs} />
            </>}
            <TimingRow label='Total' value={total} strong />
        </dl>
    </details>
}

function TimingRow({ label, value, strong = false, milestone = false }: { milestone?: boolean, label: string, value?: number, strong?: boolean }) {
    return <>
        <dt className={strong ? 'font-semibold text-ui-text' : ''}>{label}</dt>
        <dd className={strong ? 'text-right font-semibold text-ui-text' : 'text-right'}>{milestone && 'at '}{seconds(value)}</dd>
    </>
}

function seconds(value?: number) {
    return value === undefined ? '—' : `${(value / 1000).toFixed(1)}s`
}
