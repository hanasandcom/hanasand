'use client'

import { useEffect, useRef, useState } from 'react'
import { backendJsonRequest } from '@/utils/auth/backendJsonRequest'
import { useWorkspace } from '@/components/organizations/workspaceProvider'
import type { AppTarget, ComposePlan } from './composePlan'

type Action = 'deploy' | 'scale' | 'stop' | 'resume'
type State = {
    image: string, version: string, running: number, ready: boolean, stopped: boolean, replicas: number,
    plan: { port: number, container: number, path: string, postgres: boolean, redis: boolean } | null,
    operation: string, outcome: string,
}
const button = 'w-fit rounded-lg bg-ui-raised px-3 py-2 font-medium disabled:opacity-50'

export default function ManagedCompose({ app, plan, invalid }: { app: AppTarget, plan: ComposePlan, invalid: boolean }) {
    const workspace = useWorkspace()
    const [state, setState] = useState<State>()
    const [busy, setBusy] = useState(false)
    const [replicas, setReplicas] = useState(1)
    const [message, setMessage] = useState('')
    const request = useRef<AbortController | null>(null)
    useEffect(() => () => request.current?.abort(), [])
    if (workspace.serviceAccount || workspace.loading || workspace.switching || workspace.unavailable ||
        workspace.organizationId || workspace.organizationName || app.vmName.startsWith('preview-') || !app.id) return null
    const path = '/applications/' + encodeURIComponent(app.id) + '/compose'
    const managed = state?.plan
    const blocked = invalid || plan.workers > 0 || plan.expose || Number(plan.port) < 1024 || Number(plan.port) === app.guestPort
    async function refresh(action?: Action) {
        if (busy || (action && !state)) return
        const target = app.serviceName + ' on ' + app.vmName
        const phrase = action + ' ' + target + (action === 'deploy' ? ' at ' + plan.port : action === 'scale' ? ' to ' + replicas : '')
        const impact = action === 'deploy'
            ? 'Start ' + plan.replicas + ' web replicas on loopback port ' + plan.port + ' with Nginx'
                + (plan.postgres ? ', PostgreSQL' : '') + (plan.redis ? ', Redis' : '') + '.'
            : action === 'scale' ? 'Change the managed copy to ' + replicas + ' replicas. Requests can be interrupted.'
                : action === 'stop' ? 'Stop the managed containers. Keep their volumes.' : 'Start the managed containers and reuse their volumes.'
        if (action && window.prompt(impact + ' Type ' + phrase + ' to confirm.') !== phrase) return
        const controller = new AbortController()
        request.current = controller
        const post = <T,>(input: object) => backendJsonRequest<T>(path, {
            method: 'POST', cache: 'no-store', body: JSON.stringify(input), errorMessage: 'Cannot confirm Compose state.',
            signal: AbortSignal.any([controller.signal,AbortSignal.timeout(25000)]),
        })
        setBusy(true)
        setMessage('')
        try {
            if (action) {
                const response = await post<{accepted: boolean}>({
                    action, confirm: phrase, version: state!.version,
                    replicas: action === 'scale' ? replicas : action === 'deploy' ? plan.replicas : undefined,
                    plan: action === 'deploy' ? {
                        port: Number(plan.port), container: Number(plan.container), path: plan.path, redis: plan.redis, postgres: plan.postgres,
                    } : undefined,
                })
                if (!response.accepted) throw Error('Refresh before retrying.')
                setMessage('Request accepted. Checking the managed copy…')
            }
            for (let attempt = 0; attempt < 45 && !controller.signal.aborted; attempt++) {
                if (action) await new Promise(resolve => setTimeout(resolve, 5000))
                try {
                    const next = await post<State>({ action: 'inspect' })
                    setState(next)
                    setReplicas(next.replicas || 1)
                    if (action) setMessage(next.version !== state?.version && next.operation === action && next.outcome === 'completed'
                        ? 'Operation verified.' : 'Could not confirm this operation. Review the current state before retrying.')
                    return
                } catch (err) {
                    if (!action || !(err instanceof Error) || !err.message.startsWith('VM busy')) throw err
                }
            }
            throw Error('Check state again before retrying.')
        } catch (error) {
            setMessage(error instanceof Error ? error.message : 'Refresh before retrying.')
            setState(undefined)
        } finally { setBusy(false) }
    }

    return <section className='grid gap-3 border-t border-ui-border pt-4 text-sm'>
        <h4 className='font-semibold'>Managed Compose copy · {app.vmName}</h4>
        <p className='text-xs text-ui-muted'>Run the existing web image in a separate project on this VM.
            The original application stays in place. No source mounts, runtime secrets or existing databases are copied.
            Use only images safe to run twice. Background jobs and external effects can repeat.</p>
        <button type='button' className={button} disabled={busy} onClick={() => void refresh()}>
            {busy ? 'Checking…' : state ? 'Refresh managed copy' : 'Inspect VM and image'}
        </button>
        {message && <p role='status'>{message}</p>}
        {state && <p className='wrap-anywhere text-xs'>Image · {state.image}</p>}
        {state && !managed && <>
            <p>Choose a separate VM port above 1023, loopback only and zero workers.
                Managed copies use the image’s default startup command and listen on the web container port.</p>
            <p className='text-xs text-ui-muted'>Each web replica and service has a 512 MiB memory limit and half a CPU.
                PostgreSQL and Redis use new persistent volumes. Read POSTGRES_PASSWORD_FILE in the app.
                Stop retains data. Storage changes and deletion require manual VM administration.</p>
            <button type='button' className={button} disabled={busy || blocked} onClick={() => void refresh('deploy')}>
                Deploy managed copy
            </button>
        </>}
        {state && managed && <>
            <p>{state.ready ? 'Healthy' : state.stopped ? 'Stopped' : 'Check containers'} · {state.running}/{state.replicas} web replicas
                {' · '}127.0.0.1:{managed.port}{managed.path}</p>
            <p className='text-xs'>Last request · {state.operation} · {state.outcome}. Stored volumes · {
                [managed.postgres && 'PostgreSQL', managed.redis && 'Redis'].filter(Boolean).join(', ') || 'none'}.
                Back up the VM before changing storage. Stop keeps the volumes.</p>
            {state.ready && <div className='flex flex-wrap items-center gap-3'>
                <label>Web replicas <select className='rounded-lg bg-ui-raised p-2' value={replicas} disabled={busy}
                    onChange={e => setReplicas(Number(e.target.value))}>
                    {[1,2,3,4,5,6].map(n => <option key={n}>{n}</option>)}
                </select></label>
                <button type='button' disabled={busy || replicas === state.replicas} className={button}
                    onClick={() => void refresh('scale')}>Apply replica count</button>
            </div>}
            {!state.ready && <button type='button' disabled={busy} className={button}
                onClick={() => void refresh('resume')}>Start managed copy</button>}
            {!state.stopped && <button type='button' disabled={busy} className={button}
                onClick={() => void refresh('stop')}>Stop managed copy</button>}
        </>}
    </section>
}
