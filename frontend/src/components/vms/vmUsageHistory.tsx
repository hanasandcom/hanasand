import { useMemo, useState } from 'react'
import { historyCsv, quantities, vmHistory } from './vmHistory'

function display(value: number | null, unit: string) {
    return value === null ? '—' : Number(value.toFixed(2)) + unit
}

function utc(stamp: string) {
    return stamp.slice(0, 19).replace('T', ' ') + ' UTC'
}

export default function VmUsageHistory({ name, metrics }: { name: string, metrics: VMMetrics[] }) {
    const rows = useMemo(() => vmHistory(metrics, name), [metrics, name])
    const [stamp, setStamp] = useState('')
    const current = rows[0]
    if (rows.length < 2) return null
    const previous = stamp ? rows.find(row => row.stamp === stamp) : rows.at(-1)
    const expired = stamp && !previous
    return <details className='min-w-0 rounded-lg border border-ui-border bg-ui-panel p-4 text-sm text-ui-text'>
        <summary className='cursor-pointer font-medium'>Usage history · {rows.length} samples</summary>
        <div className='mt-4 flex flex-wrap items-end justify-between gap-3'>
            <label className='grid min-w-0 gap-2'>Compare {utc(current.stamp)} with
                <select value={stamp} onChange={event => setStamp(event.target.value)}
                    className='min-w-0 rounded-lg border border-ui-border bg-ui-canvas p-2'>
                    <option value=''>Oldest available · {utc(rows[rows.length - 1].stamp)}</option>
                    {expired && <option disabled value={stamp}>Sample no longer available</option>}
                    {rows.slice(1).map(row => <option key={row.stamp} value={row.stamp}>{utc(row.stamp)}</option>)}
                </select>
            </label>
            <a className='inline-flex min-h-10 items-center text-ui-primary hover:underline'
                download='vm-usage.csv' href={'data:text/csv;charset=utf-8,' + encodeURIComponent(historyCsv(rows))}>Download CSV</a>
        </div>
        {expired && <p role='status' className='mt-2 text-ui-muted'>Choose another sample to compare.</p>}
        <div className='mt-4 overflow-x-auto'>
            <table className='w-full whitespace-nowrap text-right tabular-nums'>
                <caption className='sr-only'>Resource usage across the available samples</caption>
                <thead className='text-ui-muted'><tr>
                    <th className='text-left'>Resource</th>
                    {['Earlier', 'Latest', 'Peak'].map(label => <th className='pl-4' key={label}>{label}</th>)}
                </tr></thead>
                <tbody>{quantities.map(([label, key, unit], index) => {
                    const values = rows.map(row => row.values[index]).filter(value => value !== null)
                    return <tr key={key} className='border-b border-ui-border'>
                        <th scope='row' className='py-3 text-left font-medium'>{label}</th>
                        <td className='pl-4'>{display(previous?.values[index] ?? null, unit)}</td>
                        <td className='pl-4'>{display(current.values[index], unit)}</td>
                        <td className='pl-4'>{display(values.length ? Math.max(...values) : null, unit)}</td>
                    </tr>
                })}</tbody>
            </table>
        </div>
        <p className='mt-3 text-xs text-ui-muted'>
            Peaks cover all available samples since {utc(rows[rows.length - 1].stamp)}. A dash means the value was unavailable.
        </p>
    </details>
}
