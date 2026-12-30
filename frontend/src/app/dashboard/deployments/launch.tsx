import Link from 'next/link'
import RuntimeSecrets, { runtimeValues } from './RuntimeSecrets'
import { isPreview, provisionPreview } from './previewVm'
import { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { aiClientRequest } from '@/utils/ai/client'
import { bridgeRestriction, stagingNotice } from '@/utils/ai/deploymentSource'
import CheckSource from './checkSource'
import type { Services } from './data'

const field = 'block w-full min-w-0 rounded-lg border border-ui-border bg-ui-panel p-2 text-ui-text mt-1'

export default function Launch({targets,sources,allowPreview}: Pick<Services,'targets'|'sources'|'allowPreview'>) {
    const [source,choose] = useState(sources[0]?.id)
    const [pending,setPending] = useState(false)
    const [message,set] = useState('')
    const [target, chooseTarget] = useState('')
    const request = useRef<AbortController|null>(null)
    useEffect(()=>()=>request.current?.abort(),[])
    const router = useRouter()
    const preview = target==='@preview' || isPreview(target)
    const selected = sources.find(s=>s.id===source) || sources[0]
    const available = targets?.filter(t=>t.manageable && t.status==='running')
    if (!selected) return <Link href='/ai'>Attach a repository in AI ↗</Link>
    if (!available || (!available.length && !allowPreview)) return <Link href='/vms'>Open VMs to choose a running target ↗</Link>
    return <form className='grid gap-4 rounded-xl border border-ui-border p-4 text-sm text-ui-muted' onSubmit={async event=>{
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        let vmName = String(form.get('vmName'))
        const environment = preview ? 'staging' : String(form.get('environment'))
        const fresh = vmName==='@preview'
        if (!selected.deployable || target!==vmName || (fresh ? !allowPreview : !available.some(t=>t.name===vmName))) return
        const destination = fresh ? 'a new personal VM using your compute quota' : vmName
        if (pending || !window.confirm('Deploy '+selected.name+' from remote branch '+selected.branch+' to '+destination+' ('+environment+')?')) return
        const controller = new AbortController()
        request.current = controller
        const input = {
            conversationId:selected.id,expectedRepositoryId:selected.repositoryId,environment,port:form.get('port'),
            healthPath:form.get('healthPath'),accessPolicy:'owner_only',
            gitlabToken:selected.gitlab ? String(form.get('gitlabToken') || '').trim() || undefined : undefined,
            runtimeSecrets:preview ? undefined : runtimeValues(form),
        }
        event.currentTarget.querySelectorAll<HTMLInputElement>('input[data-runtime-secret]').forEach(element=>{element.value=''})
        setPending(true)
        if (fresh) {
            try { vmName = await provisionPreview(set, controller.signal) }
            catch (error) {
                set(error instanceof Error ? error.message : 'Check the preview machine before retrying.')
                setPending(false)
                router.refresh()
                return
            }
            if (controller.signal.aborted) return
            chooseTarget(vmName)
        }
        set('Starting deployment…')
        try {
            const response = await aiClientRequest('/ai/deployments',{method:'POST',body:JSON.stringify({...input,vmName})})
            const result = await response.json()
            if (result.deployment?.status==='running') set('Health check passed. Open the launch below for its preview.')
            else set(result.deployment ? 'Deployment status · '+result.deployment.status+' · See launch events below.'
                : 'Could not start deployment. Check the target and quota.')
        } catch { set('Result unknown. Check the history before retrying.') }
        finally {setPending(false);router.refresh()}
    }}>
        <fieldset disabled={pending} className='grid min-w-0 gap-3 sm:grid-cols-2'>
            <label className='min-w-0 sm:col-span-2'>Repository and conversation
                <select className={field} value={selected.id} onChange={e=>{choose(e.target.value);chooseTarget('');set('')}}>
                    {sources.map(s=><option key={s.id} value={s.id}>{s.name} · {s.title}</option>)}
                </select>
            </label>
            <CheckSource key={selected.id} source={selected}/>
            <p className='text-xs sm:col-span-2'>{selected.deployable ? (preview ? 'Dedicated staging VM · counts toward your quota until you end the preview.' : stagingNotice) : bridgeRestriction}</p>
            <fieldset key={selected.id} disabled={!selected.deployable} className='grid min-w-0 gap-3 disabled:opacity-50 sm:col-span-2 sm:grid-cols-2'>
                <label>Target<select required className={field} name='vmName' value={target} onChange={e=>chooseTarget(e.target.value)}>
                    <option disabled value=''>Choose a VM</option>
                    {allowPreview && <option value='@preview'>New isolated preview VM</option>}{available.map(t=><option
                        key={t.name} value={t.name}>{t.name}</option>)}</select></label>
                <label>Environment<select className={field} name='environment'><option
                    value='staging'>Staging</option>{!preview && <option value='production'>Production</option>}</select></label>
                {!preview && <RuntimeSecrets key={selected.id}/>}
                {selected.gitlab && selected.owned && <label className='sm:col-span-2' data-private>One-time GitLab token · private repositories only
                    <input type='password' autoComplete='off' className={field} name='gitlabToken' data-runtime-secret placeholder='read_repository'/>
                </label>}
                <label>Port<input className={field} key={selected.id} required name='port' type='number'
                    min={1} max={65535} defaultValue={selected.api?3001:3000}/></label>
                <label>Health path<input className={field} key={selected.id} required name='healthPath'
                    pattern='/.*' defaultValue={selected.api?'/ready':'/'}/></label>
                {!!selected.variables.length && <p className='break-all sm:col-span-2'>Environment keys · {selected.variables.join(', ')}</p>}
                <Link className='self-center' href={'/ai/'+encodeURIComponent(selected.id)}>Open workspace ↗</Link>
                <button disabled={!selected.deployable} className='rounded-lg bg-ui-raised p-2 text-ui-text'>Deploy · Owner only</button>
            </fieldset>
        </fieldset>
        {message && <p role='status'>{message}</p>}
    </form>
}
