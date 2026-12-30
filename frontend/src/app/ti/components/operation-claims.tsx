import type { OperationHistory } from '@/utils/ti/search/actorIdentity'

const regions = new Intl.DisplayNames(['en'], { type: 'region' })

function Ranking({ title, rows, known, total }: {
    title: string
    rows: OperationHistory['countries']
    known: number
    total: number
}) {
    if (!rows.length) return null
    return <div className='min-w-0'>
        <h3 className='font-semibold'>{title}</h3>
        <p className='mb-3 text-xs text-ui-muted'>Reported for {known.toLocaleString('en')} of {total.toLocaleString('en')} claims</p>
        {rows.slice(0, 5).map(({ name, count }) => <div className='mb-3' key={name}>
            <div className='flex items-baseline justify-between gap-2 text-sm'>
                <span>{/^[A-Z]{2}$/.test(name) ? regions.of(name) : name}</span>
                <span className='tabular-nums'>{count.toLocaleString('en')}</span>
            </div>
            <div className='mt-1 h-1 rounded-full bg-ui-raised'>
                <div className='h-full rounded-full bg-ui-primary' style={{ width: 100 * count / rows[0].count + '%' }} />
            </div>
        </div>)}
    </div>
}

export default function OperationClaims({ history }: { history: OperationHistory }) {
    const period = history.comparison
    const peak = Math.max(1, ...history.months.map(row => row.count))
    return <section className='grid min-w-0 gap-4 border-b border-ui-border py-4' data-ti-claims>
        <div>
            <h2 className='text-xl font-semibold'>{history.count.toLocaleString('en')} public claims</h2>
            <p className='text-sm text-ui-muted'>{history.first} – {history.last} · Claims may be unverified.</p>
        </div>
        {period && <div className='border-y border-ui-border py-3' data-ti-comparison>
            <div className='flex flex-wrap items-baseline gap-x-2'>
                <strong className='text-2xl tabular-nums'>{period.recent.toLocaleString('en')}</strong>
                <span className='text-sm'>{period.basis === 'rss' ? 'claims observed via RSS' : 'claims'} in 30 days through {period.through}</span>
            </div>
            <p className='text-sm text-ui-muted'>
                {period.previous.toLocaleString('en')} in the previous 30 days · {changeLabel(period.recent, period.previous)}
            </p>
            {period.basis === 'rss' && <p className='mt-1 text-xs text-ui-muted'>Ransomware.live feed observations may differ from the catalog totals.</p>}
        </div>}
        {history.months.length > 1 && <details>
            <summary className='cursor-pointer text-sm'>Claims by month · Latest {history.months.length} active months</summary>
            <ol className='mt-3 grid gap-2'>
                {history.months.map(({ name, count }) => <li key={name} className='flex items-center gap-3 text-xs tabular-nums'>
                    <span>{name}</span>
                    <div className='flex-1'><div className='h-2 rounded-sm bg-ui-primary' style={{ width: 100 * count / peak + '%' }} /></div>
                    <span>{count}</span>
                </li>)}
            </ol>
        </details>}
        <div className='grid gap-6 sm:grid-cols-2'>
            <Ranking title='Countries' rows={history.countries} known={history.located} total={history.count} />
            <Ranking title='Industries' rows={history.sectors} known={history.classified} total={history.count} />
        </div>
        {history.lineage.length > 0 && <p className='text-sm'>Reported predecessors · {history.lineage.join(', ')}</p>}
        <p className='text-xs text-ui-muted'>
            <a className='underline' href='https://www.ransomware.live/'>Ransomware.live</a> · Checked {history.checkedAt.slice(0, 10)}.
            {' '}Same-day reports with the same title and group count once.
        </p>
    </section>
}

function changeLabel(recent: number, previous: number) {
    if (recent === previous) return 'No change'
    const difference = Math.abs(recent - previous).toLocaleString('en')
    return recent > previous ? difference + ' more' : difference + ' fewer'
}
