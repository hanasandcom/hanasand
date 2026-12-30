import { cohort, exportCohorts, percentage, segments, type Segment } from './adoption'

type Selection = { days: number, segment?: Segment, now: number }
type Props = {
    current: ReturnType<typeof cohort>
    previous: ReturnType<typeof cohort>
    selection: Selection
    onChange: (next: Selection) => void
}

export default function AdoptionPanel({ current, previous, selection, onChange }: Props) {
    const { days, segment } = selection
    const csv = exportCohorts([current, previous])
    return <section className='mb-6 rounded-xl border border-ui-border bg-ui-panel p-4' aria-label='Organization activation'>
        <div className='flex flex-wrap items-center justify-between gap-3'>
            <h2 className='font-semibold'>Organization activation</h2>
            <div className='flex flex-wrap gap-2 text-sm'>
                {[14, 30, 90].map(period => <button key={period} type='button' aria-pressed={period === days}
                    className='rounded-lg px-3 py-2 hover:bg-ui-raised aria-pressed:bg-ui-raised'
                    onClick={() => onChange({ days: period, now: selection.now })}>{period} days</button>)}
                <a className='p-2 underline' href={'data:text/csv;charset=utf-8,' + encodeURIComponent(csv)}
                    download='organization-activation.csv'>Export totals</a>
            </div>
        </div>
        <p className='mt-2 text-sm text-ui-muted'>Active organizations created in the last {days} days, compared with the{' '}
            preceding {days} days.</p>
        <div className='my-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4'>
            {(Object.keys(segments) as Segment[]).map(key => {
                const count = current[key].length
                const total = key === 'team' ? current.created.length : current.eligible
                return <button key={key} type='button' aria-pressed={segment === key}
                    className='rounded-lg border border-ui-border p-3 text-left hover:bg-ui-raised aria-pressed:border-ui-primary'
                    onClick={() => onChange({ ...selection, segment: key === segment ? undefined : key })}>
                    <span className='block text-sm text-ui-muted'>{segments[key]}</span>
                    <span className='my-1 block text-2xl font-semibold tabular-nums'>{count}
                        {key !== 'created' && <span className='ml-2 text-sm font-normal'>{percentage(count, total)}</span>}
                    </span>
                    <span className='text-xs text-ui-muted'>Previously {previous[key].length}</span>
                </button>
            })}
        </div>
        <p className='text-xs leading-5 text-ui-muted'>Activity uses the latest recorded timestamp for organizations at least a week old
            {' '}({current.eligible} eligible). Older groups have had longer to return. Membership reflects current team size.</p>
        {segment && <button className='mt-3 text-sm underline' type='button' onClick={() => onChange({ days, now: selection.now })}>
            Clear filter · {segments[segment]}</button>}
    </section>
}
