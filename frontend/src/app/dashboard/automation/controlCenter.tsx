'use client'

import ExecutionHistory from './executionHistory'
import Link from 'next/link'
import { useState } from 'react'
import { backendJsonRequest } from '@/utils/auth/backendJsonRequest'
import { stamp, useServiceData, type ConsoleData } from '../activity/serviceData'

type Control = {
    kind: string, name: string, state: string, note: string, href: string, alert: boolean
    action?: string
    stop?: { method: 'POST' | 'PUT' | 'DELETE', path: string, body?: string }
}

function controls({ policies, previews, monitors, releases }: ConsoleData): Control[] {
    const rows: Control[] = []
    for (const item of policies?.recovery || []) rows.push({
        kind: 'Recovery', name: item.vm, state: item.enabled ? 'Active' : 'Off',
        note: [item.outcome, item.restarts + '/3 restarts', stamp(item.last_check), 'Expires ' + stamp(item.expires)].join(' · '),
        href: '/agent-activity?service=' + encodeURIComponent(item.deployment), alert: item.failures > 0 || /paused/i.test(item.outcome),
        stop: item.enabled ? { path: '/service-recovery/' + encodeURIComponent(item.deployment),
            method: 'POST', body: JSON.stringify({ action: 'disable' }) } : undefined,
    })
    for (const item of policies?.scaling || []) rows.push({
        kind: 'CPU scaling', name: item.name, state: item.enabled ? 'Active' : 'Off',
        note: item.minimum + '–' + item.maximum + ' vCPU · ' + item.note + ' · ' + stamp(item.checked_at),
        href: '/infrastructure', alert: /paused/i.test(item.note),
        stop: item.enabled ? { path: '/vm/' + encodeURIComponent(item.name) + '/autoscaling',
            method: 'PUT', body: JSON.stringify({ enabled: false }) } : undefined,
    })
    for (const item of policies?.backup || []) rows.push({
        kind: 'Backup', name: item.name, state: item.enabled ? 'Active' : 'Off',
        note: item.note + ' · Last copy ' + stamp(item.last_success),
        href: '/vms/' + encodeURIComponent(item.name), alert: /fail|paused|unavailable/i.test(item.note),
    })
    for (const item of previews?.previews || []) rows.push({
        kind: 'Git preview', name: item.vm, state: item.state, note: item.repo + ' · ' + item.branch + ' · ' + stamp(item.checked_at),
        href: '/deployments', alert: ['failed', 'paused', 'quota', 'unavailable'].includes(item.state),
        stop: item.state !== 'deploying' ? { path: '/ai/git-deployments/' + encodeURIComponent(item.id), method: 'DELETE' } : undefined,
    })
    for (const item of releases?.watches || []) rows.push({
        kind: 'Release', name: item.vm, state: item.state, note: item.repo + ' · ' + item.branch
            + (item.pending ? ' · Awaiting approval ' + item.pending.slice(0, 10) : ''),
        href: '/deployments#release-controls', alert: !!item.pending || !['active', 'watching'].includes(item.state),
    })
    for (const item of releases?.rollbacks || []) rows.push({
        kind: 'Rollback', name: item.service + ' · ' + item.vm, state: item.state,
        note: item.state === 'armed' ? 'One rollback authorized until ' + stamp(item.expires) : 'Updated ' + stamp(item.updated_at),
        href: '/deployments#release-controls', alert: ['consumed', 'unverified', 'invalidated'].includes(item.state),
    })
    for (const item of monitors || []) {
        if (item.status === 'archived') continue
        const access = policies?.permissions?.find(p => p.id === item.id)
        const next = item.status === 'active' ? 'paused' : 'active'
        const scope = item.organizationId ? access?.organization || 'Organization' : 'Personal'
        const permission = access?.editable ? scope : scope + ' · Read only'
        rows.push({
            action: next === 'active' ? 'Resume' : 'Pause',
            stop: access?.editable && item.lastStatus !== 'running' ? {
                method: 'POST', path: '/service-console/automation/' + encodeURIComponent(item.id),
                body: JSON.stringify({ status: next, updatedAt: item.updatedAt }),
            } : undefined,
            kind: item.targetUrl ? 'Monitor' : 'Job', name: item.name, state: item.status,
            note: [permission, item.lastStatus || 'Pending', stamp(item.lastCompletedAt), item.nextRunAt && 'Next ' + stamp(item.nextRunAt)]
                .filter(Boolean).join(' · '),
            href: '/automation/health?monitor=' + encodeURIComponent(item.id),
            alert: item.consecutiveFailures > 0 || !!item.pausedReason && item.pausedReason !== 'Paused by owner'
                || item.lastStatus === 'failed' || item.certificateStatus === 'expiring',
        })
    }
    return rows.sort((a, b) => Number(b.alert) - Number(a.alert) || a.kind.localeCompare(b.kind))
}

export default function ControlCenter() {
    const { data, reload } = useServiceData()
    const [busy, setBusy] = useState(false)
    const [message, setMessage] = useState('')
    const [filter, setFilter] = useState('All')
    const [limit, setLimit] = useState(8)
    const rows = data ? controls(data) : []
    const alerts = rows.filter(row => row.alert)
    const visible = filter === 'All' ? rows : filter === 'Needs review' ? alerts : rows.filter(row => row.kind === filter)
    async function stop(row: Control) {
        const request = row.stop
        const action = row.action || 'Disable'
        const detail = row.action ? 'This changes the schedule for everyone using it.' : 'Existing resources remain.'
        if (!request || busy || !window.confirm(action + ' ' + row.kind + ' for ' + row.name + '? ' + detail)) return
        setBusy(true)
        try {
            await backendJsonRequest(request.path, {
                method: request.method, body: request.body, errorMessage: 'Unable to confirm the change.',
            })
            setMessage(row.kind + ' · ' + row.name + ' updated.')
        } catch (error) { setMessage(error instanceof Error ? error.message : 'Check the latest settings.') }
        finally { setBusy(false); reload() }
    }
    return <section aria-label='Automation center' className='mx-auto w-full max-w-6xl px-5 pt-8 text-sm text-ui-text'>
        <div className='flex flex-wrap items-center justify-between gap-3'>
            <h1 className='text-2xl font-semibold'>Automation center</h1>
            <button type='button' disabled={!data || busy} onClick={reload} className='underline'>Refresh</button>
        </div>
        <nav className='my-3 flex flex-wrap gap-4 text-xs text-ui-muted'>
            <Link href='/agent-activity'>Services and incidents ↗</Link>
            <Link href='/automation/workflows'>New workflow ↗</Link>
            <Link href='/automation/cron'>Scheduled jobs ↗</Link>
            <Link href='/deployments#release-controls'>Release approvals ↗</Link>
        </nav>
        {message && <p role='status'>{message}</p>}
        {!data ? <p role='status'>Loading your automations…</p> : <>
            {Object.entries(data).filter(([, result]) => !result).map(([name]) =>
                <p key={name} role='status'>Unavailable · {name}. Refresh to retry.</p>)}
            {data.policies && <p className='text-xs text-ui-muted'>
                {data.policies.active}/10 active schedules across personal and organization work.
                Changes require ownership and an active organization role of owner, admin or content for shared schedules.
            </p>}
            <div className='my-3 flex flex-wrap items-center gap-3'>
                <span>{rows.length} automations · {alerts.length} need review</span>
                <select aria-label='Filter automations' value={filter} className='rounded-lg bg-ui-panel p-2'
                    onChange={e => { setFilter(e.target.value); setLimit(8) }}>
                    {['All', 'Needs review', ...new Set(rows.map(row => row.kind))].map(k => <option key={k}>{k}</option>)}
                </select>
            </div>
            <div className='divide-y divide-ui-border rounded-xl border border-ui-border px-4'>
                {!visible.length && <p className='py-3 text-ui-muted'>No matching automations.</p>}
                {visible.slice(0, limit).map((row, index) => <div key={row.href + index}
                    className='flex flex-wrap items-center justify-between gap-3 py-3'>
                    <Link href={row.href} className='min-w-0 flex-1 wrap-anywhere hover:underline'>
                        <strong>{row.kind}</strong> · {row.name}
                        <span className='block text-xs text-ui-muted'>{row.note}</span>
                    </Link>
                    <span className={row.alert ? 'text-ui-danger' : 'text-ui-muted'}>{row.alert && 'Review · '}{row.state}</span>
                    <Link className='text-xs underline' href={row.href}>Manage</Link>
                    {row.stop && <button disabled={busy} type='button' className='text-xs underline'
                        onClick={() => void stop(row)}>{row.action || 'Disable'}</button>}
                </div>)}
            </div>
            {visible.length > limit && <button type='button' className='mt-3 underline'
                onClick={() => setLimit(n => n + 8)}>Show more</button>}
        </>}
        <ExecutionHistory />
    </section>
}
