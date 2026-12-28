import type { InferenceTiming } from '../workbench/inferenceTiming'

export function InferenceTimingDetails({ timing }: { timing?: InferenceTiming }) {
    if (!timing || timing.completedMs === undefined) return null
    return <p aria-label='Inference timing' className='mt-2 text-[11px] tabular-nums text-ui-muted'>
        Files {seconds(timing.attachmentRetrievalMs)} retrieve · {seconds(timing.attachmentExtractionMs)} extract
        {' · '}Queue {seconds(timing.queueMs)} · first token {seconds(timing.firstTokenMs)}
        {' · '}Model {seconds(timing.modelMs)} · total {seconds(timing.completedMs)}
    </p>
}

function seconds(value?: number) {
    return value === undefined ? '—' : `${(value / 1000).toFixed(1)}s`
}
