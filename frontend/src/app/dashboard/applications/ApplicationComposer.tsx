'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Boxes, Download } from 'lucide-react'
import { useWorkspace } from '@/components/organizations/workspaceProvider'
import { backendJsonRequest } from '@/utils/auth/backendJsonRequest'
import Autoscaling from '../infrastructure/autoscaling'
import { canProvision } from '../infrastructure/capacity'
import { composeFiles, initialPlan, planError, readPlan, type AppTarget, type ComposePlan } from './composePlan'
import ManagedCompose from './ManagedCompose'
import ComposeDiagram from './ComposeDiagram'

const button = 'inline-flex items-center gap-2 rounded-lg bg-ui-raised px-3 py-2 text-sm disabled:opacity-50'

function VmScaling({ name }: { name: string }) {
    const workspace = useWorkspace()
    const [cpu, setCpu] = useState<number>()
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    if (workspace.organizationId || workspace.organizationName || workspace.serviceAccount || workspace.unavailable
        || workspace.switching || workspace.loading || name.startsWith('preview-')) return null
    async function inspect() {
        setBusy(true)
        setError('')
        try {
            const rows = await backendJsonRequest<VM[]>('/vm/' + encodeURIComponent(name), {
                cache: 'no-store', signal: AbortSignal.timeout(15000), errorMessage: 'Unable to load the server.',
            })
            const vm = rows.find(row => row.name === name)
            if (!vm || !canProvision(vm, workspace) || vm.organization_id || vm.type !== 'virtual-machine') {
                throw Error('Requires a personal VM you can manage.')
            }
            setCpu(Number(vm.limits_cpu))
        } catch (err) { setError(err instanceof Error ? err.message : 'VM unavailable.') }
        finally { setBusy(false) }
    }
    return <div className='grid gap-2 border-t border-ui-border pt-3 text-xs'>
        <h4 className='font-semibold'>Live server capacity · {name}</h4>
        <p>CPU changes affect every application on this VM. CPU autoscaling does not adjust container counts.</p>
        {cpu === undefined ? <button type='button' className={button + ' w-fit'} disabled={busy} onClick={inspect}>
            {busy ? 'Checking server…' : 'Load live CPU controls'}
        </button> : <Autoscaling name={name} cpu={cpu} organizationId=''/>}
        {error && <p role='alert'>{error}</p>}
        <Link className='w-fit underline' href={'/vms/' + encodeURIComponent(name)}>Memory, disk and backups ↗</Link>
    </div>
}

export default function ApplicationComposer({ app }: { app: AppTarget }) {
    const [plan, setPlan] = useState(() => initialPlan(app.guestPort, true))
    const [error, setError] = useState('')
    const [busy, setBusy] = useState(false)
    const [doc, select] = useState<keyof ReturnType<typeof composeFiles>>('docker-compose.yml')
    const invalid = planError(plan)
    const files = invalid ? null : composeFiles(plan, app.serviceName)
    const count = 1 + plan.replicas + plan.workers + Number(plan.postgres) + Number(plan.redis)
    function change(fields: Partial<ComposePlan>) {
        setPlan(previous => ({ ...previous, ...fields }))
        setError('')
    }
    async function download() {
        if (!files || busy) return
        setBusy(true)
        setError('')
        try {
            const { zipSync, strToU8 } = await import('fflate')
            const zip = zipSync(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)])))
            const url = URL.createObjectURL(new Blob([new Uint8Array(zip)], { type: 'application/zip' }))
            const link = document.createElement('a')
            link.href = url
            link.download = app.serviceName + '-compose.zip'
            link.click()
            setTimeout(() => URL.revokeObjectURL(url), 30000)
        } catch { setError('Could not prepare the download. Try again.') }
        finally { setBusy(false) }
    }
    return <details id='compose' className='scroll-mt-20 rounded-xl border border-ui-border p-4'>
        <summary className='flex cursor-pointer items-center gap-2 font-medium'>
            <Boxes size={18}/> Compose services and scale
        </summary>
        <div className='mt-4 grid min-w-0 gap-4'>
            <p>Build a new Docker Compose plan for {app.serviceName}. The suggested VM port is separate from your launch. Check that it’s free before deploying.</p>
            <fieldset disabled={busy} className='grid min-w-0 gap-3'>
                <div className='grid min-w-0 gap-3 sm:grid-cols-3'>
                    {([['port', 'VM port'], ['container', 'Web container port'], ['path', 'Health path']] as const)
                        .map(([key, title]) => <label className='grid min-w-0 gap-1' key={key}>{title}
                            <input value={plan[key]} type={key === 'path' ? 'text' : 'number'}
                                className='min-w-0 rounded-lg border border-ui-border bg-ui-panel p-2'
                                onChange={e => change({ [key]: e.target.value })}/>
                        </label>)}
                </div>
                <label className='flex items-center gap-2'>
                    <input type='checkbox' checked={plan.expose} onChange={e => change({ expose: e.target.checked })}/>
                    Export only · Bind the gateway to all VM interfaces
                </label>
                {plan.expose && <p role='status'>Running the exported project may expose this port directly. Check your firewall and app authentication.</p>}
                <ComposeDiagram plan={plan} change={change}/>
                <p>{count} containers · One VM · Use stateless web replicas or shared sessions.</p>
                {plan.postgres && <p className='wrap-anywhere'>For an exported project, set up /etc/hanasand/{app.serviceName}/db-password on the VM.
                    Your app must read POSTGRES_PASSWORD_FILE. Back up the database before changing storage.</p>}
                <div className='flex flex-wrap items-center gap-3'>
                    <button type='button' disabled={!files} onClick={download} className={button}>
                        <Download size={16}/> Download Compose ZIP
                    </button>
                    <label className='grid min-w-0 gap-1 text-xs'>Load saved hanasand-plan.json
                        <input type='file' accept='.json' className='max-w-full' onChange={async e => {
                            const file = e.target.files?.[0]
                            e.target.value = ''
                            if (!file) return
                            setBusy(true)
                            try {
                                if (file.size > 8192) throw Error()
                                change(readPlan(await file.text()))
                            } catch { setError('Choose a valid hanasand-plan.json from a Compose export.') }
                            finally { setBusy(false) }
                        }}/>
                    </label>
                </div>
            </fieldset>
            {(invalid || error) && <p role='alert' className='text-ui-danger'>{invalid || error}</p>}
            {files && <details>
                <summary className='cursor-pointer text-ui-primary'>Review generated files</summary>
                <div className='my-2 flex flex-wrap gap-2'>{Object.keys(files).map(file =>
                    <button key={file} type='button' className={button + ' aria-pressed:text-ui-primary'} aria-pressed={file === doc}
                        onClick={() => select(file as typeof doc)}>{file}</button>)}</div>
                <pre className='max-h-72 overflow-auto rounded-lg bg-ui-panel p-3 text-xs'>{files[doc]}</pre>
            </details>}
            <p className='text-xs leading-5 text-ui-muted'>Read SETUP.txt, merge with your repository’s Dockerfile and Compose configuration,
                then test on a separate staging VM. This layout uses manual recovery. Keep existing guarded deployments separate.</p>
            {app.id && <ManagedCompose key={app.id} app={app} plan={plan} invalid={!!invalid}/>}
            <VmScaling name={app.vmName}/>
        </div>
    </details>
}
