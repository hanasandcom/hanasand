import Link from 'next/link'
import { useEffect, useState } from 'react'
import { backendJsonRequest } from '@/utils/auth/backendJsonRequest'
import { stamp } from '../activity/serviceData'

type Run = { id: string, ref: string, name: string, status: string, at: string, kind: string, warning: boolean }
type Result = { rows: Run[], more: boolean }

export default function ExecutionHistory() {
    const [term, setTerm] = useState('')
    const [query, setQuery] = useState({ q: '', page: 1, errors: false })
    const [data, setData] = useState<Result | null>()
    useEffect(() => {
        const controller = new AbortController()
        const params = new URLSearchParams({ q: query.q, page: String(query.page), errors: query.errors ? '1' : '0' })
        backendJsonRequest<Result>('/service-console/history?' + params, {
            cache: 'no-store', signal: controller.signal, errorMessage: 'History unavailable.',
        }).then(result => {
            if (!controller.signal.aborted) setData(result)
        }).catch(() => { if (!controller.signal.aborted) setData(null) })
        return () => controller.abort()
    }, [query])
    function search(page: number, q: string, errors: boolean) {
        setData(undefined)
        setQuery({ page, q, errors })
    }
    return <details className='my-4 rounded-xl border border-ui-border p-4 text-sm'>
        <summary className='cursor-pointer font-semibold'>Execution history · Last 30 days</summary>
        <p className='mt-2 text-xs text-ui-muted'>Includes current schedules, your deployments and the last ten recovery changes
            per policy. Open an entry for its history or deployment controls.</p>
        <form className='my-3 flex flex-wrap items-center gap-3' onSubmit={e => {
            e.preventDefault()
            search(1, term, query.errors)
        }}>
            <input type='search' aria-label='Search execution history' value={term} onChange={e => setTerm(e.target.value)}
                placeholder='Name, status, type or run ID' maxLength={100} className='min-w-0 flex-1 rounded bg-ui-panel p-2' />
            <label className='flex items-center gap-2 text-xs'>
                <input type='checkbox' checked={query.errors} onChange={e => search(1, term, e.target.checked)} />
                Failures and warnings
            </label>
            <button className='rounded-lg bg-ui-raised px-3 py-2'>Search</button>
        </form>
        {data === null ? <p role='alert'>History unavailable. Search again to retry.</p> :
            !data ? <p role='status'>Loading history…</p> : !data.rows.length ? <p>No matching runs.</p> :
                data.rows.map(row => <Link key={row.kind + row.id}
                    href={row.kind === 'monitor' ? '/automation/health?monitor=' + encodeURIComponent(row.ref)
                        : row.kind === 'deployment' ? '/deployments' : '/agent-activity?service=' + encodeURIComponent(row.ref)}
                    className='flex flex-wrap gap-2 border-t border-ui-border py-2 text-xs hover:underline'>
                    <time className='text-ui-muted'>{stamp(row.at)}</time>
                    <span className='min-w-0 flex-1 wrap-anywhere'>{row.kind} · {row.name}</span>
                    <span>{row.warning ? 'Warning · ' : ''}{row.status} ↗</span>
                </Link>)}
        {(query.page > 1 || data?.more) && <div className='mt-3 flex gap-3 text-xs'>
            <button type='button' disabled={query.page === 1} onClick={() => search(query.page - 1, query.q, query.errors)}>
                Previous
            </button>
            <span>Page {query.page}</span>
            <button type='button' disabled={!data?.more} onClick={() => search(query.page + 1, query.q, query.errors)}>Next</button>
        </div>}
    </details>
}
