'use client'

import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { RefreshCw, Rocket } from 'lucide-react'
import { aiClientRequest } from '@/utils/ai/client'
import { serviceLogsLink } from '@/utils/toolHandoffs'
import type { Services } from './data'
import { deploymentContext } from './incident'
import GitPreviews from './GitPreviews'
import PreviewInventory from './previewInventory'
import Launch from './launch'

function stamp(time: string) {
    return new Date(time).toLocaleString('en-GB',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'UTC'})+' UTC'
}

export default function Center({targets,sources,deployments,releases,quota,ready,allowPreview}: Services) {
    const router = useRouter()
    const [busy,start] = useTransition()
    const [pending,wait] = useState(false)
    const [notice,set] = useState('')
    const [query,search] = useState('')
    const [history,toggle] = useState(false)
    const live = deployments.some(d=>['syncing','building','healthchecking'].includes(d.status))
    useEffect(()=>{
        if (!live || busy) return
        const timer = setInterval(()=>{if (!document.hidden) start(()=>router.refresh())},10000)
        return ()=>clearInterval(timer)
    },[live,busy,router])
    async function mark(release: AIRelease) {
        if (!confirm('Mark '+stamp(release.createdAt)+' on '+release.vmName
            +' for rollback? Runtime restoration is a separate manual step.')) return
        wait(true)
        try {
            const response = await aiClientRequest('/ai/releases/'+encodeURIComponent(release.id)+'/rollback',{method:'POST'})
            set(response.ok && (await response.json()).release
                ?'Rollback target marked. Restore the runtime manually.':'Could not mark rollback target.')
        } catch { set('Check the release history before retrying.') }
        finally { wait(false);router.refresh() }
    }
    const matches = (text: string)=>text.toLowerCase().includes(query.trim().toLowerCase())
    const runs = deployments.filter(d=>matches([d.vmName,d.serviceName,d.status].join(' ')))
    const versions = releases.filter(r=>matches([r.vmName,r.id,r.status].join(' ')))
    return <section className='mx-auto w-full max-w-4xl space-y-5 py-6 text-sm'>
        <header className='flex items-center justify-between'>
            <h1 className='text-3xl font-bold tracking-tight'>Deployments</h1>
            <button disabled={busy} aria-label='Refresh deployments' onClick={()=>start(()=>router.refresh())}
                className='rounded-lg p-3 hover:bg-ui-panel'>
                <RefreshCw size={17} className={busy?'animate-spin':''}/>
            </button>
        </header>
        <div className='flex flex-wrap items-center justify-between gap-2 text-ui-muted'>
            <Link href='/infrastructure'>Infrastructure ↗</Link>
            {quota && <span>{quota.remaining} launches left · resets {stamp(quota.resetsAt)}</span>}
        </div>
        <PreviewInventory targets={targets}/>
        {allowPreview && ready && <GitPreviews targets={targets} sources={sources} deployments={deployments}/>}
        {!ready ? <p role='status'>Deployment history unavailable. Refresh to retry.</p> : <>
            <details>
                <summary className='mb-3 flex cursor-pointer items-center gap-2 rounded-xl bg-ui-panel p-3'>
                    <Rocket size={16}/> New deployment</summary>
                <Launch allowPreview={allowPreview} sources={sources} targets={targets} deployments={deployments} quota={quota}/>
            </details>
            <div className='flex flex-wrap justify-between gap-3'>
                <div className='rounded-xl bg-ui-panel p-1'>
                    {['Launches','Releases'].map((name,i)=><button key={name} aria-pressed={history===!!i}
                        onClick={()=>{toggle(!!i);search('')}}
                        className='rounded-lg px-3 py-2 text-ui-muted aria-pressed:bg-ui-raised aria-pressed:text-ui-text'>{name}</button>)}
                </div>
                <input type='search' className='min-w-0 rounded-xl border border-ui-border bg-ui-panel px-3 py-2' value={query}
                    placeholder='Filter by VM or status' aria-label='Filter history' onChange={e=>search(e.target.value)}/>
            </div>
            {notice && <p role='status'>{notice}</p>}
            {!(history?versions:runs).length && <p className='py-6 text-center text-ui-muted'>{query?'No matches.':'No history yet.'}</p>}
            {history ? versions.map(r=><div key={r.id}
                className='flex flex-wrap items-center justify-between gap-3 border-t border-ui-border pt-4'>
                <Link href={'/ai/'+encodeURIComponent(r.conversationId)}>{r.vmName} · {stamp(r.createdAt)} ↗</Link>
                <span>{r.status.replaceAll('_',' ')}</span>
                {r.status==='superseded' && r.trust?.recovery?.rollbackAvailable!==false &&
                    <button className='rounded-lg bg-ui-panel p-2' disabled={pending}
                        onClick={()=>void mark(r)}>Mark rollback target</button>}
            </div>) : runs.map(d=><details key={d.id} id={'run-'+d.id} className='border-t border-ui-border pt-4'>
                <summary className='cursor-pointer wrap-break-word'>
                    <span className='float-right ml-2 text-ui-muted'>{d.status}</span>
                    {d.serviceName} · {d.vmName}
                    <span className='mt-1 block text-xs text-ui-muted'>{stamp(d.updatedAt)}</span>
                </summary>
                <div className='mt-4 flex flex-wrap gap-4'>
                    <Link href={'/ai/'+encodeURIComponent(d.conversationId)}>Workspace ↗</Link>
                    <Link href={'/vms/'+encodeURIComponent(d.vmName)}>Machine ↗</Link>
                    {targets?.some(t=>t.name===d.vmName && t.manageable && t.status==='running') &&
                        <Link href={'/vms/'+encodeURIComponent(d.vmName)+'/console'}>Live terminal ↗</Link>}
                    <Link href={serviceLogsLink(d.serviceName)}>Service logs ↗</Link>
                    <button type='button' onClick={()=>window.dispatchEvent(
                        new CustomEvent('hanasand:investigate',{detail:deploymentContext(d)}))}>Investigate with AI</button>
                    {d.previewUrl && /^https?:\/\//i.test(d.previewUrl) && <a href={d.previewUrl}
                        target='_blank' rel='noopener noreferrer'>Preview ↗</a>}
                </div>
                {d.healthcheckUrl && <p className='mt-3 wrap-anywhere text-xs text-ui-muted'>
                    Launch check · {d.healthcheckUrl} · {d.status==='running' ? 'Passed at launch' :
                        d.events?.some(event=>event.stage==='healthcheck_failed') ? 'Failed' : 'No verified result'}
                </p>}
                {d.failureReason && <p className='mt-3 wrap-break-word text-ui-danger'>{d.failureReason}</p>}
                <ol className='mt-3 max-h-80 space-y-2 overflow-auto rounded-xl bg-ui-panel p-4 font-mono text-xs'>
                    {d.events?.length?d.events.map((e,i)=><li key={i} className='whitespace-pre-wrap break-all'>
                        <span className='text-ui-muted'>{stamp(e.timestamp)} · {e.stage} </span>{e.message}
                    </li>):<li>No launch events recorded.</li>}
                </ol>
            </details>)}
        </>}
    </section>
}
