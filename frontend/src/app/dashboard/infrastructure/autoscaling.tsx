import { useState } from 'react'
import { backendJsonRequest } from '@/utils/auth/backendJsonRequest'

type Policy = {
    enabled: boolean
    minimum?: number
    maximum?: number
    checkedAt?: string
    changedAt?: string
    lastAction?: string
    note?: string
}

export default function Autoscaling({ name, organizationId, cpu }: { name: string, organizationId: string, cpu: number }) {
    const [policy, setPolicy] = useState<Policy>()
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const [minimum, setMinimum] = useState('')
    const [maximum, setMaximum] = useState('')
    async function request(enabled?: boolean) {
        if (busy) return
        setBusy(true)
        setError('')
        try {
            const next = await backendJsonRequest<Policy>('/vm/' + encodeURIComponent(name) + '/autoscaling', {
                method: enabled === undefined ? 'GET' : 'PUT', cache: 'no-store',
                signal: AbortSignal.timeout(20000),
                headers: { 'Content-Type': 'application/json', ...(organizationId ? { 'x-organization-id': organizationId } : {}) },
                body: enabled === undefined ? undefined : JSON.stringify({ enabled, minimum: Number(minimum), maximum: Number(maximum) }),
                errorMessage: 'Autoscaling settings unavailable.',
            })
            setPolicy(next)
            const valid = Number.isInteger(cpu) && cpu > 0 && cpu <= 32
            setMinimum(String(next.minimum ?? (valid ? Math.min(cpu, 31) : '')))
            setMaximum(String(next.maximum ?? (valid ? Math.min(cpu + 1, 32) : '')))
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : 'Check the settings again.')
            setPolicy(undefined)
        } finally {
            setBusy(false)
        }
    }
    const button = 'text-ui-primary hover:underline disabled:opacity-50'
    return <details className='border-t border-ui-border pt-3' onToggle={e => {
        if (e.currentTarget.open && !busy) void request()
    }}>
        <summary className='cursor-pointer font-medium'>CPU autoscaling{policy && (policy.enabled ? ' · On' : ' · Off')}</summary>
        <div className='mt-2 grid justify-items-start gap-2 text-xs'>
            <p>Five consecutive running readings at 80% CPU or higher add one vCPU.
                At 20% or lower, five readings remove one. Changes are at least 15 minutes apart.</p>
            <p>Choose limits that include the current count. Live resizing requires a compatible guest on a local VM without failover.
                Disabling keeps the current allocation.</p>
            {busy && <p role='status'>Checking settings…</p>}
            {error && <p role='alert'>{error}</p>}
            {policy && <>
                <p role='status'>{policy.note || 'Off by default.'}</p>
                {policy.checkedAt && <p>Last check · {new Date(policy.checkedAt).toLocaleString()}</p>}
                {policy.changedAt && policy.lastAction && <p>{policy.lastAction} · {new Date(policy.changedAt).toLocaleString()}</p>}
                <form className='flex flex-wrap items-end gap-3' onSubmit={e => { e.preventDefault(); void request(true) }}>
                    <label>Minimum vCPUs
                        <input className='block rounded border border-ui-border bg-transparent p-2' required disabled={busy}
                            type='number' min={1} max={31} value={minimum} onChange={e => setMinimum(e.target.value)} />
                    </label>
                    <label>Maximum vCPUs
                        <input className='block rounded border border-ui-border bg-transparent p-2' required disabled={busy}
                            type='number' min={Number(minimum) + 1} max={32} value={maximum} onChange={e => setMaximum(e.target.value)} />
                    </label>
                    <button className={button} disabled={busy}>{policy.enabled ? 'Save limits' : 'Enable autoscaling'}</button>
                </form>
                {policy.enabled && <button className={button} disabled={busy} type='button'
                    onClick={() => void request(false)}>Disable autoscaling</button>}
            </>}
            <button type='button' disabled={busy} className={button} onClick={() => void request()}>Refresh settings</button>
        </div>
    </details>
}
