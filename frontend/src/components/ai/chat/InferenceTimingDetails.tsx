import type { InferenceTiming } from '../workbench/inferenceTiming'
import { ChevronDown, Clock3 } from 'lucide-react'

export function InferenceTimingDetails({ timing }: { timing?: InferenceTiming }) {
    if (!timing || timing.completedMs === undefined) return null
    return <details aria-label='Inference timing' className='ml-auto w-fit shrink-0 text-[11px] open:basis-full tabular-nums text-ui-muted'>
        <summary className='ml-auto flex h-7 w-fit cursor-pointer list-none items-center gap-1.5 rounded-full border border-transparent px-1.5 py-1 hover:border-ui-border hover:bg-ui-raised hover:text-ui-text [&::-webkit-details-marker]:hidden'>
            <Clock3 size={13} aria-hidden='true' />
            <span>{seconds(timing.completedMs)}</span>
            <ChevronDown size={12} aria-hidden='true' />
        </summary>
        <dl className='mt-1 ml-auto grid w-fit min-w-48 grid-cols-[1fr_auto] gap-x-5 gap-y-1 rounded-xl border border-ui-border bg-ui-panel p-3 shadow-lg'>
            <TimingRow label='Files retrieved' value={timing.attachmentRetrievalMs} />
            <TimingRow label='File extraction' value={timing.attachmentExtractionMs} />
            <TimingRow label='Queue' value={timing.queueMs} />
            <TimingRow label='First token' value={timing.firstTokenMs} />
            <TimingRow label='Model' value={timing.modelMs} />
            <TimingRow label='Total' value={timing.completedMs} strong />
        </dl>
    </details>
}

function TimingRow({ label, value, strong = false }: { label: string, value?: number, strong?: boolean }) {
    return <>
        <dt className={strong ? 'font-semibold text-ui-text' : ''}>{label}</dt>
        <dd className={strong ? 'text-right font-semibold text-ui-text' : 'text-right'}>{seconds(value)}</dd>
    </>
}

function seconds(value?: number) {
    return value === undefined ? '—' : `${(value / 1000).toFixed(1)}s`
}
