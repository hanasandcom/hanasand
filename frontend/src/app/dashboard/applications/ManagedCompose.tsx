'use client'

import { useEffect, useRef, useState } from 'react'
import { backendJsonRequest } from '@/utils/auth/backendJsonRequest'
import { useWorkspace } from '@/components/organizations/workspaceProvider'
import type { AppTarget, ComposePlan } from './composePlan'

import ComposePublication from './ComposePublication'
import ComposeRuntimeFields, { runtimeInput, type ManagedPlan } from './ComposeRuntimeFields'

type Action = 'configure' | 'deploy' | 'scale' | 'stop' | 'resume'
type State = {
    image: string, version: string, running: number, ready: boolean, stopped: boolean, replicas: number,
    plan: ManagedPlan | null, workers: number, envNames: string[], secretNames: string[],
    operation: string, outcome: string,
}
const button = 'w-fit rounded-lg bg-ui-raised px-3 py-2 font-medium disabled:opacity-50'

export default function ManagedCompose({ app, plan, invalid }: { app: AppTarget, plan: ComposePlan, invalid: boolean }) {
    const editor = useRef<HTMLFormElement>(null)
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
    const blocked = invalid || Number(plan.port) < 1024 || Number(plan.port) === app.guestPort
    async function refresh(action?: Action) {
        if (busy || (action && !state)) return
        const update = action === 'deploy' || action === 'configure'
        const config = update && editor.current ? runtimeInput(editor.current, plan, managed) : null
        const count = action === 'deploy' ? plan.replicas : replicas
        const target = app.serviceName + ' on ' + app.vmName
        const phrase = action + ' ' + target + (config ? ' at ' + config.plan.port + (config.plan.publicHttp ? ' public HTTP' : '')
            : action === 'scale' ? ' to ' + replicas : '')
        const impact = config
            ? 'Start ' + count + ' web replicas and ' + config.plan.workers + ' workers on '
                + (config.plan.publicHttp ? 'all network interfaces, exposing HTTP port ' : 'loopback port ') + config.plan.port
                + (config.plan.postgres ? ', PostgreSQL' : '') + (config.plan.redis ? ', Redis' : '')
                + (config.plan.linkedPostgres || config.plan.linkedRedis ? ', with live database access' : '') + '.'
            : action === 'scale' ? 'Change the managed copy to ' + replicas + ' replicas. Requests can be interrupted.'
                : action === 'stop' ? 'Stop the managed containers. Keep their volumes.' : 'Start the managed containers and reuse their volumes.'
        if (action && window.prompt(impact + ' Type ' + phrase + ' to confirm.') !== phrase) return
        if (config) editor.current?.querySelectorAll<HTMLInputElement>('input[type=password]').forEach(input => { input.value = '' })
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
                    replicas: action === 'scale' || config ? count : undefined,
                    ...config,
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
        {state && (!managed || state.stopped) && <form key={state.version} ref={editor} className='grid gap-3' onSubmit={event => {
            event.preventDefault()
            void refresh(managed ? 'configure' : 'deploy')
        }}>
            {!managed && <p>Choose a separate VM port above 1023. Public binding requires a separate confirmation below.
                Built-in PostgreSQL and Redis use new persistent volumes. Read POSTGRES_PASSWORD_FILE for PostgreSQL.</p>}
            <fieldset disabled={busy} className='min-w-0'>
                <ComposeRuntimeFields managed={managed ?? null} plan={plan}/>
            </fieldset>
            <button type='submit' className={button} disabled={busy || (!managed && blocked)}>
                {managed ? 'Save settings and start' : 'Deploy managed copy'}
            </button>
        </form>}
        {state && managed && <>
            <p>{state.ready ? 'Healthy' : state.stopped ? 'Stopped' : 'Check containers'} · {state.running}/{state.replicas} web replicas
                {' · '}{state.workers}/{managed.workers} workers · {managed.publicHttp ? 'All interfaces' : 'Loopback'} · {managed.port}{managed.path}</p>
            <p className='text-xs'>{managed.cpu} vCPU and {managed.memory} MiB per app container.
                Stop the managed copy to edit settings. Gateway port, path and built-in databases stay fixed.</p>
            <p className='wrap-anywhere text-xs'>Environment · {state.envNames.join(', ') || 'none'} · Secret files · {state.secretNames.join(', ') || 'none'}</p>
            {managed.publicHttp && state.ready && <ComposePublication app={app} port={managed.port} version={state.version}/>}
            <p className='text-xs'>Last request · {state.operation} · {state.outcome}. Stored volumes · {
                [managed.volume && '/data', managed.postgres && 'PostgreSQL', managed.redis && 'Redis'].filter(Boolean).join(', ') || 'none'}.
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
