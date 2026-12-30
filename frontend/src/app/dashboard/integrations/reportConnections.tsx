'use client'

import Link from 'next/link'
import { useState } from 'react'
import { connectors, reportExport } from './reportExport'

type Connector = keyof typeof connectors

export default function ReportConnections({ id, name }: { id: string, name: string }) {
    const [target, choose] = useState<Connector>('slack')
    const [days, select] = useState<7 | 30>(7)
    const [report, show] = useState<ReturnType<typeof reportExport>>()
    const [busy, setBusy] = useState(false)
    const [error, fail] = useState(false)
    const [label, description, keys] = connectors[target]

    async function preview() {
        fail(false)
        show(undefined)
        setBusy(true)
        try {
            const query = new URLSearchParams({ organizationId: id })
            const res = await fetch('/api/findings/alerts?' + query, { cache: 'no-store', signal: AbortSignal.timeout(15000) })
            if (!res.ok) throw Error()
            show(reportExport((await res.json()).alerts, Date.now(), days))
        } catch { fail(true) }
        finally { setBusy(false) }
    }

    return <details className='rounded-xl border border-ui-border bg-ui-panel p-4'>
        <summary className='cursor-pointer font-semibold'>Report exports · Slack, Teams, GitHub, Jira and Splunk</summary>
        <p className='my-3 text-ui-muted'>Prepare aggregate metrics for {name}. Nothing is sent from this page.</p>
        <div className='flex flex-wrap gap-2'>
            {Object.entries(connectors).map(([key, [title]]) =>
                <button key={key} className='rounded-lg border border-ui-border px-3 py-2 aria-pressed:bg-ui-raised'
                    aria-pressed={target === key} onClick={() => choose(key as Connector)}>{title}</button>)}
        </div>
        <p className='my-3'>{description}</p>
        <div className='flex flex-wrap gap-3'>
            <select className='rounded-lg border border-ui-border bg-ui-panel p-2' aria-label='Reporting window'
                value={days} disabled={busy} onChange={event => {
                    select(event.target.value === '30' ? 30 : 7)
                    show(undefined)
                    fail(false)
                }}>
                <option value='7'>Last 7 days</option>
                <option value='30'>Last 30 days</option>
            </select>
            <button className='rounded-lg bg-ui-raised px-3 py-2' disabled={busy} onClick={preview}>
                {busy ? 'Preparing…' : 'Preview counts'}
            </button>
        </div>
        {error && <p role='alert' className='mt-3'>Could not load findings. Check workspace access and try again.</p>}
        {report && <div className='my-4 space-y-2 rounded-lg bg-ui-raised p-4' aria-live='polite'>
            <p>Available findings through {new Date(report.end).toISOString().slice(0, 16).replace('T', ' ')} UTC</p>
            {report.metrics.map(row => <div key={row.label} className='flex flex-wrap justify-between gap-2'>
                <span>{row.label}</span><span className='tabular-nums'>{row.now} · previously {row.before}</span>
            </div>)}
            <a className='inline-block underline' download='hanasand-metrics.json'
                href={'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(report))}>
                Download metrics for {label}
            </a>
        </div>}
        <p className='mt-4'>An operator can preview the download on a trusted host with the Hanasand repository.</p>
        <code className='my-2 block wrap-break-word'>python3 scripts/report-connectors/deliver.py {target} hanasand-metrics.json</code>
        <p className='text-ui-muted'>For delivery, configure {keys} in the operator’s secret manager.
            Confirm the recipient before running with <code>--send</code>.</p>
        <Link className='mt-3 inline-block underline' href='/executive-reports'>Review the full report</Link>
    </details>
}
