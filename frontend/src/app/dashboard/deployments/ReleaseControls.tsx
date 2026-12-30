'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { GitCompare, RotateCcw } from 'lucide-react'
import { aiClientRequest } from '@/utils/ai/client'

type Release = {
    id: string; deployment_id: string; vm_name: string; service_name: string; vm_created: string; repository_id: string; repo: string
    environment: string; revision: string; image: string; config_hash: string; status: string; live: boolean
    branch: string; created_at: string
}
type Watch = { id: string, release_id: string, vm: string, repo: string, branch: string, state: string, pending?: string }
type Rollback = { id: string, deployment: string, vm: string, service: string, target_image: string, state: string, expires: string }
type Inventory = { releases: Release[], watches: Watch[], rollbacks: Rollback[] }
type Change = 'watch' | 'rollback' | 'approve' | 'promote'
const button = 'rounded-lg bg-ui-raised px-3 py-2 disabled:opacity-50'
const describe = (r: Release) => [r.vm_name,r.service_name,r.environment,r.revision.slice(0,10),
    new Date(r.created_at).toLocaleString()].join(' · ')

export default function ReleaseControls({scope}: {scope?: {vmName: string, serviceName: string}}) {
    const router = useRouter()
    const [inventory,setInventory] = useState<Inventory>()
    const [busy,setBusy] = useState(false)
    const [message,setMessage] = useState('')
    const [selected,select] = useState('')
    const [compared,compare] = useState('')
    const [open,setOpen] = useState(!!scope)
    useEffect(()=>{
        if (location.hash==='#release-controls') {
            setOpen(true)
            compare(new URLSearchParams(location.search).get('compare') || '')
        }
    },[])
    useEffect(()=>{
        if (!open || busy) return
        let live = true
        async function load() {
            try {
                const response = await aiClientRequest('/ai/release-controls',{cache:'no-store'})
                if (!response.ok) throw Error()
                const data = await response.json()
                if (live) setInventory(data)
            } catch { if (live) setMessage('Could not load release controls. Close and reopen to retry.') }
        }
        void load()
        const timer = setInterval(()=>{ if (!document.hidden) void load() },60000)
        return ()=>{ live=false; clearInterval(timer) }
    },[open,busy])
    const active = inventory?.releases.filter(r=>r.live && r.status==='current'
        && (!scope || (r.vm_name===scope.vmName && r.service_name===scope.serviceName))) || []
    const requested = inventory?.releases.find(r=>r.id===compared)
    const current = active.find(r=>r.id===selected) || active.find(r=>r.vm_name===requested?.vm_name &&
        r.service_name===requested?.service_name) || active[0]
    const choices = inventory?.releases.filter(r=>current && current.id!==r.id && r.repository_id===current.repository_id &&
        r.branch===current.branch && r.repo===current.repo && r.service_name===current.service_name) || []
    const other = choices.find(r=>r.id===compared)
    const protectedLaunch = inventory?.rollbacks?.some(r=>r.deployment===current?.deployment_id)
    const watch = inventory?.watches.find(w=>w.release_id===current?.id)
    const eligible = (r: Release) => r.vm_name===current.vm_name && r.vm_created===current.vm_created &&
        r.status==='superseded' && !r.live && r.environment===current.environment &&
        r.config_hash===current.config_hash && r.image!==current.image
    const prior = inventory?.releases.filter(r => current && r.vm_name===current.vm_name &&
        r.service_name===current.service_name && r.vm_created===current.vm_created && r.status==='superseded')
        .sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at))[0]
    const previous = choices.filter(eligible).sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at))[0]
    const rollback = other && eligible(other)
    const promote = other && other.live && other.status==='current' && other.environment==='staging' &&
        current.environment==='production' && other.vm_name!==current.vm_name && other.revision!==current.revision
    async function submit(path: string, body?: object) {
        if (busy) return
        setBusy(true)
        setMessage('')
        try {
            const result = await aiClientRequest(path,body ? { method:'POST', body:JSON.stringify(body) } : {method:'DELETE'})
            const data = await result.json().catch(()=>null)
            if (!result.ok || !data?.ok) return setMessage(data?.error || 'Refresh before retrying. Check whether a launch is active.')
            setMessage(data.deploymentId ? 'Deployment passed its health checks.' : 'Release settings updated.')
            select('')
            compare('')
            router.refresh()
        } catch { setMessage('Operation unconfirmed. Check release history before retrying.') }
        finally { setBusy(false) }
    }
    function protect() {
        if (!other || !rollback) return
        const phrase = 'protect '+current.vm_name+' '+other.image.slice(7,19)
        const warning = 'Authorize one automatic rollback of '+current.service_name+' on '+current.vm_name+
            ' to '+other.image+' for up to two hours after a failed recovery and repeated unhealthy checks. '+
            'This interrupts requests and does not restore data. Type '+phrase+' to confirm.'
        if (window.prompt(warning)!==phrase) return
        void submit('/ai/recovery-consent',{current:current.id,target:other.id,currentImage:current.image,
            targetImage:other.image,confirm:phrase})
    }
    function change(action: Change) {
        const source = action==='approve' || action==='watch' ? current : other
        if (!source) return
        const revision = action==='approve' ? watch?.pending : source.revision
        const phrase = action+' '+current.vm_name
        const explanation = action==='watch' ? 'Check '+current.repo+' on '+current.branch+' every 5 minutes. Approval required.'
            : action==='rollback' ? 'Restore retained image '+source.image+'. Data and Git checkout will stay unchanged.'
                : 'Rebuild '+current.repo+' at '+revision+' on production. This will replace the running application.'
        if (window.prompt(explanation+' Type '+phrase+' to confirm.')!==phrase) return
        void submit('/ai/releases/'+encodeURIComponent(source.id)+'/'+action,{current:current.id,revision,confirm:phrase})
    }
    return <details id='release-controls' open={open} onToggle={e=>setOpen(e.currentTarget.open)}>
        <summary className='flex cursor-pointer items-center gap-2 border-b border-ui-border py-3'>
            <GitCompare size={16}/> Compare releases, promote or roll back
        </summary>
        <div className='grid min-w-0 grid-cols-1 gap-3 py-3 wrap-anywhere
            [&_label]:min-w-0 [&_select]:min-w-0 [&_input]:min-w-0 [&_input]:max-w-full'>
            <p className='text-ui-muted'>Use private GitHub deployments with a stateless Compose build and Docker health check.
                Launch staging and production on separate VMs from the same imported branch.</p>
            {inventory && !active.length && <p>No verified active releases yet.</p>}
            {inventory && compared && !other && <p>The selected release has no matching guarded deployment.</p>}
            {current && <>
                <label>Active release
                    <select className='block w-full rounded-lg bg-ui-raised p-2' value={current.id} disabled={busy}
                        onChange={e=>{select(e.target.value);compare('')}}>
                        {active.map(r=><option value={r.id} key={r.id}>{describe(r)}</option>)}
                    </select>
                </label>
                <p className='break-all'>{current.repo} · {current.branch} · Image {current.image.slice(7,19)}</p>
                {choices.length>0 && <select aria-label='Compare release' disabled={busy} value={other?.id || ''}
                    onChange={e=>{select(current.id);compare(e.target.value)}} className='w-full rounded-lg bg-ui-raised p-2'>
                    <option value=''>Compare with another release</option>
                    {choices.map(r=><option value={r.id} key={r.id}>{describe(r)}</option>)}
                </select>}
                {!other && (previous ? <button className={button+' flex items-center gap-2'} onClick={()=>compare(previous.id)}>
                    <RotateCcw size={16}/> Review rollback to {previous.revision.slice(0,10)}
                </button> : <p>No compatible prior image for this server, branch and configuration.</p>)}
                {other && <div className='space-y-2'>
                    <p>Image {other.image.slice(7,19)} · Config {current.config_hash===other.config_hash?'matches':'differs'}</p>
                    <a className='underline' href={'https://github.com/'+current.repo+'/compare/'+current.revision+'...'+other.revision}
                        target='_blank' rel='noopener noreferrer'>Compare commits on GitHub ↗</a>
                    {rollback && <p>Restarts this service with the retained image. Database contents, volumes and Git checkout stay unchanged.</p>}
                    {rollback ? <button className={button} disabled={busy} onClick={()=>change('rollback')}><RotateCcw size={16} className='mr-2 inline'/>Roll back to {other.revision.slice(0,10)}</button>
                        : promote ? <button className={button} disabled={busy}
                            onClick={()=>change('promote')}>Verify staging and promote revision</button>
                            : <p>This pair is available for comparison only.</p>}
                </div>}
                {rollback && prior?.id===other.id && !protectedLaunch && !current.vm_name.startsWith('preview-') && <div className='space-y-2'>
                    <p>Enable recovery in Activity and choose the immediately previous image. If a restart fails and
                        three recent health checks fail, the service can roll back once within two hours.</p>
                    <button className={button} disabled={busy} onClick={protect}>Authorize one automatic rollback</button>
                </div>}
                {current.environment==='production' && !watch &&
                    <button disabled={busy} className={button} onClick={()=>change('watch')}>Watch production branch for approval</button>}
                {watch?.pending && watch.state==='pending' && <div>
                    <a className='underline' href={'https://github.com/'+current.repo+'/compare/'+current.revision+'...'+watch.pending}
                        target='_blank' rel='noopener noreferrer'>Review changes ↗</a>
                    <button disabled={busy} className={button} onClick={()=>change('approve')}>Approve {watch.pending.slice(0,10)}</button>
                </div>}
            </>}
            {inventory?.rollbacks?.filter(r=>!scope || (r.vm===scope.vmName && r.service===scope.serviceName)).map(r=><div key={r.id} className='flex flex-wrap items-center justify-between gap-2'>
                <p className='break-all'>{r.vm} · {r.service} → {r.target_image.slice(7,19)} · Rollback {r.state}
                    {r.state==='armed' && ' until '+new Date(r.expires).toLocaleString()}</p>
                {r.state==='armed' && <button className={button} disabled={busy}
                    onClick={()=>void submit('/ai/recovery-consent/'+encodeURIComponent(r.id))}>Cancel authorization</button>}
            </div>)}
            {inventory?.watches.filter(w=>!scope || w.release_id===current?.id).map(w=><div key={w.id} className='flex flex-wrap items-center justify-between gap-2'>
                <p className='break-all'>{w.repo} · {w.branch} → {w.vm} · {w.state}</p>
                <button disabled={busy || w.state==='deploying'} className={button}
                    onClick={()=>void submit('/ai/production-watches/'+encodeURIComponent(w.id))}>Stop watching</button>
            </div>)}
            {(busy || message) && <p role='status'>{busy?'Working…':message}</p>}
        </div>
    </details>
}
