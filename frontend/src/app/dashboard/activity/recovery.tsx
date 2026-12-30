'use client'

import { useEffect, useState } from 'react'
import { backendJsonRequest } from '@/utils/auth/backendJsonRequest'

type Policy = {
    enabled: boolean, outcome: string, expires: string, last_check: string | null, restarts: number,
    history: { at: string, event: string }[],
}
type Target = { service: string, vm: string, container: string, uuid: string }
type Response = { policy?: Policy | null } & Partial<Target>
const time = (value: string) => new Date(value).toLocaleString()

export default function Recovery({ deployment }: { deployment: string }) {
    const [policy, setPolicy] = useState<Policy | null>()
    const [target, setTarget] = useState<Target>()
    const [name, setName] = useState('')
    const [error, setError] = useState('')
    const [pending, setPending] = useState(false)
    const path = '/service-recovery/' + encodeURIComponent(deployment)
    const phrase = target ? target.service + '@' + target.vm : ''
    useEffect(() => {
        if (pending) return
        let current = true
        async function load() {
            try {
                const result = await backendJsonRequest<Response>(path, { cache: 'no-store', errorMessage: 'Recovery unavailable.' })
                if (current) setPolicy(result.policy ?? null)
            } catch {
                if (current) setError('Unable to refresh the recovery policy.')
            }
        }
        void load()
        const timer = setInterval(() => { if (!document.hidden) void load() }, 60000)
        return () => { current = false; clearInterval(timer) }
    }, [path, pending])
    async function act(action: 'inspect' | 'enable' | 'disable') {
        if (pending) return
        setPending(true)
        setError('')
        try {
            const result = await backendJsonRequest<Response>(path, {
                method: 'POST', body: JSON.stringify({ action, confirm: name, container: target?.container, uuid: target?.uuid }),
                errorMessage: 'Recovery request failed.',
            })
            if (result.service && result.vm && result.container && result.uuid) setTarget(result as Target)
            else { setPolicy(result.policy ?? null); setTarget(undefined) }
            setName('')
        } catch (cause) { setError(cause instanceof Error ? cause.message : 'Recovery request failed.') }
        finally { setPending(false) }
    }
    const button = 'w-fit rounded-lg bg-ui-raised px-3 py-2 font-semibold disabled:opacity-50'
    return <details className='border-t border-ui-border pt-3 text-xs'>
        <summary className='cursor-pointer font-semibold'>Automatic recovery · {policy === undefined ? 'Checking' :
            policy?.enabled ? 'On' : 'Off'}</summary>
        <div className='mt-3 grid gap-3'>
            <p>For a stateless Compose service on your private VM. After three unhealthy observations, AI can restart this
                container once per hour, up to three times per seven-day authorization. A restart interrupts requests.</p>
            <p>Only health counters go to the model. Recovery stops when the deployment changes or a restart cannot be verified.</p>
            {policy && <>
                <p>{policy.outcome} · {policy.restarts}/3 restarts · Expires {time(policy.expires)}</p>
                {policy.last_check && <p>Last checked {time(policy.last_check)}</p>}
                <ul>{policy.history.map(item => <li key={item.at}>{time(item.at)} · {item.event}</li>)}</ul>
            </>}
            {policy?.enabled ? <button className={button} disabled={pending} onClick={() => act('disable')}>Disable recovery</button>
                : target ? <>
                    <p>Container {target.container.slice(0, 12)} · Confirm only if this service is safe to restart unattended.</p>
                    <label>Type {phrase}
                        <input className='mt-1 block rounded border border-ui-border bg-ui-canvas p-2' value={name}
                            onChange={event => setName(event.target.value)} />
                    </label>
                    <button className={button} disabled={pending || name !== phrase} onClick={() => act('enable')}>
                        Enable for seven days
                    </button>
                </> : <button className={button} disabled={pending || policy === undefined} onClick={() => act('inspect')}>
                    Inspect recovery target
                </button>}
            {pending && <p role='status'>Checking target…</p>}
            {error && <p role='alert'>{error}</p>}
        </div>
    </details>
}
