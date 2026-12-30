'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowUpRight, CheckCircle2, Circle, CircleHelp } from 'lucide-react'
import { useWorkspace } from '@/components/organizations/workspaceProvider'
import { activationSteps } from './steps'

async function load(path: string, signal: AbortSignal) {
    try {
        const response = await fetch(path, { cache: 'no-store', signal })
        if (response.ok) return await response.json()
    } catch {
        // Keep independently verified steps visible when another endpoint is down.
    }
}

export default function Progress() {
    const { organizationId, organizationName, loading, unavailable, switching } = useWorkspace()
    return <div className='mx-auto max-w-3xl px-4 py-10 text-ui-text'>
        <p className='text-sm text-ui-muted'>Organization setup</p>
        <h1 className='mt-2 text-3xl font-semibold tracking-tight'>Check your monitoring</h1>
        {loading || switching ? <p role='status'>Checking workspace…</p>
            : unavailable ? <p role='alert'>Organization details are unavailable. Retry from the workspace menu.</p>
                : organizationId ? <Checklist key={organizationId} id={organizationId} name={organizationName} />
                    : <p className='my-5'>Select an organization in the workspace menu or{' '}
                        <Link className='underline' href='/organizations'>create one</Link>.</p>}
        <nav className='my-6 flex flex-wrap gap-5 text-sm font-semibold underline underline-offset-4'>
            <Link href='/setup'>Personal setup</Link>
            <Link href='/notifications'>Notifications</Link>
            <Link href='/executive-reports'>Executive report</Link>
        </nav>
    </div>
}

export function Checklist({ id, name }: { id: string, name: string }) {
    const [attempt, refresh] = useState(0)
    const [rows, setRows] = useState<ReturnType<typeof activationSteps>>()
    useEffect(() => {
        const controller = new AbortController()
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(12000)])
        const base = '/api/organizations/' + encodeURIComponent(id)
        void Promise.all([load(base + '/alert-readiness', signal), load(base + '/webhooks', signal)])
            .then(([organization, hooks]) => {
                if (controller.signal.aborted) return
                const destinations = hooks?.destinations ?? hooks?.webhooks
                setRows(activationSteps(id, organization?.alertReadiness, Array.isArray(destinations) ? destinations : undefined,
                    Array.isArray(hooks?.destinationHealth) ? hooks.destinationHealth : undefined))
            })
        return () => controller.abort()
    }, [id, attempt])
    if (!rows) return <p className='mt-8' role='status'>Checking setup…</p>
    const required = rows.filter(step => !step.optional)
    const complete = required.filter(step => step.done).length
    const next = required.find(step => step.done === false)
    return <>
        <div className='my-6 rounded-2xl border border-ui-border bg-ui-panel p-5'>
            <div className='flex flex-wrap items-center justify-between gap-3'>
                <h2 className='font-semibold'>{name} · {complete} of {required.length} checks confirmed</h2>
                <button className='rounded-lg bg-ui-raised px-3 py-2 text-sm' onClick={() => {
                    setRows(undefined)
                    refresh(n => n + 1)
                }}>Check again</button>
            </div>
            <progress aria-label='Checks confirmed' value={complete} max={required.length} className='my-3 h-2 w-full accent-ui-primary' />
            <p className='text-sm text-ui-muted'>{complete === required.length
                ? 'Monitoring is configured. Review incoming findings for accuracy.'
                : 'Unavailable checks may need administrator access. A configured destination does not guarantee delivery.'}</p>
        </div>
        {rows.map(step => {
            const Icon = step.done ? CheckCircle2 : step.done === false ? Circle : CircleHelp
            return <Link key={step.title} href={step.href}
                className='flex gap-3 border-b border-ui-border py-4 hover:bg-ui-raised'>
                <Icon size={19} className={step.done ? 'shrink-0 text-ui-success' : 'shrink-0 text-ui-muted'} />
                <div className='flex-1'>
                    <h2 className='text-sm font-semibold'>{step.title}{step.optional && ' (optional)'}</h2>
                    <p className='mt-1 text-sm text-ui-muted'>{step.done === undefined ? 'Status unavailable' : step.detail}</p>
                </div>
                <span className='text-xs text-ui-muted'>{step.done ? 'Confirmed' : step === next ? 'Up next' : ''}</span>
                <ArrowUpRight size={16} />
            </Link>
        })}
    </>
}
