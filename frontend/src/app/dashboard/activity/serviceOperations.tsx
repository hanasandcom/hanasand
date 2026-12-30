'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { evidence } from '@/components/ai/assistant/evidence'
import { openHomeChat } from '@/components/header/homeChat'
import { serviceLogsLink } from '@/utils/toolHandoffs'
import { diagnosis, publicCheck, type Operation } from './operations'
import ServiceOverview from './serviceOverview'
import Recovery from './recovery'
import ServiceWatch from './serviceWatch'

export default function ServiceOperations({ targets, selected }: { targets: Operation[], selected?: string }) {
    const [choice, choose] = useState('')
    const id = selected || choice
    const target = targets.find(item => item.id === id)
    return <section aria-label='Service operations' className='mb-6 grid gap-3 rounded-xl border border-ui-border p-4 text-sm'>
        <div className='flex flex-wrap items-center justify-between gap-2'>
            <h2 className='font-semibold'>Service operations</h2>
            <Link className='text-xs hover:underline' href='/deployments'>Review deployments ↗</Link>
        </div>
        {!selected && targets.length > 0 && <select aria-label='Service and VM'
            className='min-w-0 rounded-lg bg-ui-panel p-2' value={target?.id || ''} onChange={event => choose(event.target.value)}>
            <option value=''>All services</option>
            {targets.map(item => <option key={item.id} value={item.id}>{item.serviceName} on {item.vmName}</option>)}
        </select>}
        {!targets.length ? <p className='text-ui-muted'>Deploy a service to investigate its logs and monitor availability here.</p>
            : <ServiceOverview targets={targets} selected={target} clear={selected ? undefined : () => choose('')} />}
        {id && !target && <p role='status'>The deployment changed. Select the current service to continue.</p>}
        {target && <Review key={JSON.stringify(target)} target={target} />}
    </section>
}

function Review({ target }: { target: Operation }) {
    const [hours, setHours] = useState(1)
    const [signals, setSignals] = useState('')
    const [busy, setBusy] = useState(false)
    const [endpoint, setEndpoint] = useState(target.endpoint)
    const [url, setUrl] = useState(target.endpoint)
    const request = useRef<AbortController | null>(null)
    useEffect(() => () => request.current?.abort(), [])

    async function collect() {
        request.current?.abort()
        const controller = new AbortController()
        request.current = controller
        setBusy(true)
        setSignals('')
        try {
            const scope = { service: target.serviceName, vm: target.vmName, severity: '', windowHours: hours, description: '' }
            const text = await evidence(scope, AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]))
            if (!controller.signal.aborted) setSignals(text)
        } finally {
            if (!controller.signal.aborted) setBusy(false)
        }
    }
    const prompt = diagnosis(target, hours, signals)
    return <>
        <div className='flex flex-wrap items-center gap-3 text-xs'>
            {target.repo && <span className='wrap-anywhere'>{target.repo}</span>}
            <Link className='underline' href={serviceLogsLink(target.serviceName)}>Service logs</Link>
            <Link className='underline' href={'/vms/' + encodeURIComponent(target.vmName)}>VM details</Link>
        </div>
        <div className='flex flex-wrap items-center gap-3'>
            <select aria-label='Investigation period' className='rounded-lg bg-ui-panel p-2' value={hours} disabled={busy}
                onChange={event => { setHours(Number(event.target.value)); setSignals('') }}>
                {[1, 6, 24].map(n => <option key={n} value={n}>Last {n}h</option>)}
            </select>
            <button type='button' className='rounded-lg bg-ui-raised px-3 py-2 font-semibold' onClick={collect} disabled={busy}>
                {busy ? 'Collecting…' : signals ? 'Refresh evidence' : 'Collect evidence'}
            </button>
        </div>
        {signals && <>
            <pre className='max-h-64 overflow-auto rounded-lg bg-ui-canvas p-3 text-xs whitespace-pre-wrap wrap-anywhere'>{prompt}</pre>
            <p className='text-xs text-ui-muted'>Review the prompt above. Approve any proposed changes separately in chat.</p>
            <button className='w-fit rounded-lg bg-ui-text px-3 py-2 text-ui-canvas' type='button'
                onClick={() => openHomeChat(prompt)}>Send investigation to AI</button>
        </>}
        {target.status === 'running' && <Recovery deployment={target.id} />}
        {endpoint ? <>
            <ServiceWatch key={endpoint} target={{ ...target, endpoint }} />
            <button type='button' className='w-fit text-xs underline' onClick={() => setEndpoint('')}>Change endpoint</button>
        </> : <form className='flex flex-wrap items-end gap-2' onSubmit={event => {
            event.preventDefault()
            setEndpoint(publicCheck(url))
        }}>
            <label className='grid min-w-0 flex-1 gap-1 text-xs'>Public HTTPS endpoint for recurring checks
                <input className='min-w-0 rounded bg-ui-panel p-2' type='url' value={url} placeholder='https://app.example.com/health'
                    onChange={event => setUrl(event.target.value)} />
            </label>
            <button type='submit' disabled={!publicCheck(url)}
                className='rounded bg-ui-raised p-2 disabled:opacity-50'>Review check</button>
            {url && !publicCheck(url) && <p className='w-full text-xs'>Use a public HTTPS root or /health URL without credentials.</p>}
        </form>}
    </>
}
