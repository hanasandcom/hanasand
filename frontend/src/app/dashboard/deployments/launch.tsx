'use client'

import { appLink } from '../applications/links'
import ApplicationCost from '../applications/ApplicationCost'
import LaunchProgress, { launchReceipt } from './LaunchProgress'
import Link from 'next/link'
import ServiceSettings from './ServiceSettings'
import RuntimeSecrets, { runtimeValues } from './RuntimeSecrets'
import { isPreview, provisionPreview } from './previewVm'
import { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { aiClientRequest } from '@/utils/ai/client'
import { bridgeRestriction, stagingNotice } from '@/utils/ai/deploymentSource'
import { launchBlock, reusableProbe } from './launchPlan'
import CheckSource from './checkSource'
import type { Services } from './data'

const field = 'mt-1.5 block h-10 w-full min-w-0 max-w-full truncate rounded-lg border border-ui-border bg-ui-panel px-3 text-ui-text'

type Inputs = Pick<Services, 'targets' | 'sources' | 'allowPreview' | 'deployments' | 'quota'>

export default function Launch({targets, sources, allowPreview, deployments, quota, initialSource}: Inputs & {initialSource?: string}) {
    const [environmentName, changeEnv] = useState('staging')
    const [priorId, pickPrior] = useState('')
    const [source,choose] = useState(initialSource || sources[0]?.id)
    const [pending,setPending] = useState(false)
    const [published,showApplication] = useState('')
    const [receipt, record] = useState<ReturnType<typeof launchReceipt> | null>(null)
    const [message,set] = useState('')
    const [target, chooseTarget] = useState('')
    const request = useRef<AbortController|null>(null)
    useEffect(()=>()=>request.current?.abort(),[])
    const router = useRouter()
    function resetTarget(value: string) {
        record(null)
        chooseTarget(value)
        showApplication('')
        set('')
    }
    const preview = target==='@preview' || isPreview(target)
    const selected = sources.find(s=>s.id===source) || sources[0]
    const available = targets?.filter(t=>t.manageable && t.status==='running')
    if (initialSource && !sources.some(s=>s.id===initialSource)) return <Link href='/applications?new=1'>Source unavailable. Choose a repository ↗</Link>
    if (!selected) return <Link href='/ai'>Attach a repository in AI ↗</Link>
    if (!available || (!available.length && !allowPreview)) return <Link href='/vms'>Open VMs to choose a running target ↗</Link>
    const profiles = deployments.flatMap(run => {
        const probe = reusableProbe(selected, run)
        return probe ? [{ run, probe }] : []
    })
    const prior = profiles.find(entry => entry.run.id === priorId)
    const replacing = preview && target!=='@preview' && deployments.some(d=>d.vmName===target && d.status==='running')
    const blocked = launchBlock(replacing && quota ? {...quota, runningRemaining:1} : quota, target === '@preview')
    const formKey = JSON.stringify([selected.id, selected.repositoryId, selected.branch, prior?.run.id])
    return <form className='@container/launch grid min-w-0 grid-cols-1 gap-4 py-1 text-sm text-ui-muted wrap-anywhere'
        onSubmit={async event=>{
            event.preventDefault()
            showApplication('')
            const form = new FormData(event.currentTarget)
            let vmName = String(form.get('vmName'))
            const environment = preview ? 'staging' : String(form.get('environment'))
            const fresh = vmName==='@preview'
            if (!selected.deployable || target!==vmName || (fresh ? !allowPreview : !available.some(t=>t.name===vmName))) return
            const destination = fresh ? 'a new personal VM using your compute quota' : vmName
            const confirm = 'Deploy '+selected.name+' from remote branch '+selected.branch+' to '+destination+' ('+environment+')?'
            if (pending || blocked || !window.confirm(confirm)) return
            const controller = new AbortController()
            request.current = controller
            const input = {
                conversationId:selected.id,expectedRepositoryId:selected.repositoryId,environment,port:form.get('port'),
                healthPath:form.get('healthPath'),accessPolicy:'owner_only',
                gitlabToken:selected.gitlab ? String(form.get('gitlabToken') || '').trim() || undefined : undefined,
                runtimeSecrets:preview ? undefined : runtimeValues(form),
            }
            event.currentTarget.querySelectorAll<HTMLInputElement>('input[data-runtime-secret]').forEach(element=>{element.value=''})
            record(null)
            setPending(true)
            if (fresh) {
                try { vmName = await provisionPreview(set, controller.signal) }
                catch (error) {
                    if (controller.signal.aborted) return
                    set(error instanceof Error ? error.message : 'Check the preview machine before retrying.')
                    setPending(false)
                    router.refresh()
                    return
                }
                if (controller.signal.aborted) return
                chooseTarget(vmName)
            }
            set('Waiting for deployment on '+vmName+'…')
            try {
                const response = await aiClientRequest('/ai/deployments',{
                    method:'POST',signal:controller.signal,body:JSON.stringify({...input,vmName}),
                })
                const result = await response.json()
                if (controller.signal.aborted) return
                if (result.deployment) record(launchReceipt(result.deployment))
                if (allowPreview && result.deployment?.serviceName && result.deployment.vmName) showApplication(appLink(result.deployment))
                if (result.deployment?.status==='running') set(preview
                    ? 'Preview passed its health check. Deploy to a regular VM to publish.'
                    : 'Private health check passed. Review deployment history for details.')
                else if (['blocked','failed'].includes(result.deployment?.status)) set('Deployment stopped on '+vmName+'.')
                else if (response.status===429) set('Deployment limit reached. Review your quota and running services.')
                else if (response.status===403) set('Check your permission to deploy to this VM.')
                else if (!result.deployment && response.status>=400 && response.status<500)
                    set('Could not start deployment. Check the repository and VM selection.')
                else set('Check deployment history before retrying.')
            } catch {
                if (!controller.signal.aborted) set('Result unknown. Check the history before retrying.')
            } finally {
                if (!controller.signal.aborted) {
                    setPending(false)
                    router.refresh()
                }
            }
        }}>
        <fieldset disabled={pending} className='grid min-w-0 grid-cols-1 gap-3 [&>label]:min-w-0 @min-[30rem]/launch:grid-cols-2'>
            <label className='min-w-0 col-span-full'>Repository and conversation
                <select className={field} value={selected.id} onChange={e=>{choose(e.target.value);pickPrior('');resetTarget('')}}>
                    {sources.map(s=><option key={s.id} value={s.id}>{s.name} · {s.title}</option>)}
                </select>
            </label>
            <CheckSource key={formKey} source={selected}/>
            {profiles.length > 0 && <label className='min-w-0 col-span-full'>
                Reuse a launch configuration
                <select value={prior?.run.id ?? ''} className={field} onChange={event => {
                    pickPrior(event.target.value)
                    resetTarget('')
                }}>
                    <option value=''>Stack defaults</option>
                    {profiles.map(({run, probe}) => <option key={run.id} value={run.id}>
                        {run.serviceName} · {run.vmName} · {run.status} · port {probe.port} ·{' '}
                        {new Date(run.updatedAt).toLocaleString('en-GB', { timeZone: 'UTC' })} UTC
                    </option>)}
                </select>
            </label>}
            {prior && <div className='grid gap-2 text-xs col-span-full'>
                <p>Copied the port and health path. Choose a target and review its saved variables.
                    Launches use the latest remote branch, which may have changed since this run.</p>
                {allowPreview && <button type='button' className='justify-self-start rounded-lg bg-ui-raised px-3 py-2 text-ui-text'
                    onClick={() => resetTarget('@preview')}>Use a new isolated preview</button>}
            </div>}
            <p className='text-xs col-span-full'>{!selected.deployable ? bridgeRestriction : preview
                ? 'Dedicated staging VM · counts toward your quota until you end the preview.' : environmentName === 'production'
                    ? 'Production deployment can replace the running service on ' + (target || 'the selected VM') + '.'
                    : stagingNotice}</p>
            <fieldset key={formKey} disabled={!selected.deployable}
                className='grid min-w-0 grid-cols-1 gap-3 [&>label]:min-w-0
                    disabled:opacity-50 col-span-full @min-[30rem]/launch:grid-cols-2'>
                <label>Target<select required className={field} name='vmName' value={target}
                    onChange={e=>{changeEnv('staging'); resetTarget(e.target.value)}}>
                    <option disabled value=''>Choose a VM</option>
                    {allowPreview && <option value='@preview'>New isolated preview VM</option>}{available.map(t=><option
                        key={t.name} value={t.name}>{t.name} · {t.host}{t.standby ? ' · standby '+t.standby : ''}</option>)}</select></label>
                <label>Environment<select className={field} name='environment' value={preview?'staging':environmentName}
                    onChange={e=>changeEnv(e.target.value)}><option
                        value='staging'>Staging</option>{!preview && <option value='production'>Production</option>}</select></label>
                <ApplicationCost target={target} personal={target === '@preview' || !!available.find(t => t.name === target)?.personal} />
                {!preview && <RuntimeSecrets key={target+environmentName}/>}
                {!preview && !selected.gitlab && selected.owned && available.some(t=>t.name===target && t.personal) &&
                    <ServiceSettings key={JSON.stringify([target,environmentName,selected.id,selected.branch])}
                        conversationId={selected.id} vmName={target} environment={environmentName} repositoryId={selected.repositoryId}
                        name={selected.name} github={!selected.gitlab} branch={selected.branch}/>}
                {selected.gitlab && selected.owned && <label className='col-span-full' data-private>
                    One-time GitLab token · private repositories only
                    <input key={target} type='password' autoComplete='off' className={field} name='gitlabToken'
                        data-runtime-secret placeholder='read_repository'/>
                </label>}
                {!prior && selected.profile?.framework && <p className='col-span-full'>Detected {selected.profile.framework}.
                    Check the suggested port and health path against your container.</p>}
                <label>Port<input className={field} key={selected.id} required name='port' type='number'
                    min={1} max={65535} defaultValue={prior?.probe.port ?? selected.profile?.port ?? (selected.api ? 3001 : 3000)}/></label>
                <label>Health path<input className={field} key={selected.id} required name='healthPath'
                    pattern='/.*' defaultValue={prior?.probe.path ?? selected.profile?.health ?? (selected.api ? '/ready' : '/')}/></label>
                {!!selected.variables.length && <p className='break-all col-span-full'>
                    Environment keys · {selected.variables.join(', ')}</p>}
                {blocked && <p role='status' className='col-span-full'>{blocked}</p>}
                <div className='col-span-full flex flex-wrap items-center justify-between gap-3 border-t border-ui-border pt-3'>
                    <Link className='self-center hover:text-ui-text' href={'/ai/'+encodeURIComponent(selected.id)}>Open workspace ↗</Link>
                    <button aria-label={'Deploy · Owner only · ' + (preview ? 'Preview' : environmentName)}
                        disabled={!selected.deployable || !!blocked}
                        className='min-h-10 rounded-lg bg-ui-text px-4 font-medium text-ui-canvas disabled:opacity-50'>
                        {pending ? 'Deploying…' : preview ? 'Deploy preview' : 'Deploy to ' + environmentName}
                    </button>
                </div>
            </fieldset>
        </fieldset>
        {published && <Link className='underline' href={published}>Open application ↗</Link>}
        <LaunchProgress pending={pending} message={message} receipt={receipt}/>
    </form>
}
