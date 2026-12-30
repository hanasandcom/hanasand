import { useState } from 'react'
import { compareChange, sampleText } from './changeComparison'
import type { LogSearchResult } from '@/utils/logs/search'

export default function ChangeReview({ data, refresh, busy }: {
    data: LogSearchResult, refresh: () => void, busy: boolean
}) {
    const [when, setWhen] = useState('')
    const [minutes, setMinutes] = useState(5)
    const through = data.generated_at ? Date.parse(data.generated_at)
        : data.rows.reduce((latest, row) => Math.max(latest, Date.parse(row.event_timestamp) || 0), 0)
    const result = compareChange(data.rows, Date.parse(when), through, minutes)
    const partial = Boolean(data.next_cursor || data.rows.length < (data.total_events ?? 0))
    const labels = result && ['Before: ' + sampleText(result.before), 'After: ' + sampleText(result.after)]
    function review() {
        if (!result || !labels) return
        const detail = [
            'Compare these filtered log samples with deployment and VM evidence. Use read-only checks.',
            'Propose a fix, a rollback condition and a test. Do not infer recovery from missing events or a sample alone.',
            minutes + ' minutes each side of ' + result.change, ...labels,
        ].join('\n')
        window.dispatchEvent(new CustomEvent('hanasand:investigate', { detail }))
    }
    return <details className='border-b border-ui-border p-3 text-sm text-ui-text'>
        <summary className='cursor-pointer font-medium'>Compare logs before and after a change</summary>
        <p className='my-2 text-xs text-ui-muted'>Uses loaded results only. P95 needs 20 timed requests per window.</p>
        <div className='flex flex-wrap items-end gap-3'>
            <label>Change time (local)
                <input type='datetime-local' value={when} onChange={event => setWhen(event.target.value)}
                    className='mt-1 block max-w-full rounded border border-ui-border bg-ui-canvas p-2' />
            </label>
            <label>Each window
                <select value={minutes} onChange={event => setMinutes(Number(event.target.value))}
                    className='mt-1 block rounded border border-ui-border bg-ui-canvas p-2'>
                    {[5, 15, 30].map(n => <option key={n} value={n}>{n} min</option>)}
                </select>
            </label>
            <button type='button' onClick={refresh} disabled={busy} className='rounded bg-ui-raised p-2'>Refresh sample</button>
        </div>
        <div aria-live='polite' className='mt-2 grid gap-1 text-xs'>
            {when && !result && <p>Choose a time with a full window before the last sample update, or refresh later.</p>}
            {result && <>
                <p>Change at {result.change} · UTC</p>
                {labels?.map(label => <p key={label}>{label}</p>)}
                {partial && <p>More matches exist. Load more results or narrow the filters.</p>}
                {result.before.events > 0 && result.after.events > 0
                    ? <button type='button' disabled={busy} className='w-fit py-2 font-semibold text-ui-primary hover:underline'
                        onClick={review}>Review comparison with AI</button>
                    : <p>Both windows need data. Expand the search range or adjust the filters.</p>}
            </>}
        </div>
    </details>
}
