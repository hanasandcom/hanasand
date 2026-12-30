'use client'

import { useState } from 'react'
import { GitBranch } from 'lucide-react'
import { aiClientRequest } from '@/utils/ai/client'
import type { Services } from './data'

type Source = { vm: string, repo: string, branch: string }
type Watch = Source & { id: string, state: string, checked_at: string, head: string, pull_number?: number }
type Candidate = Source & { deploymentId: string }
const path = '/ai/git-deployments'
const action = 'rounded-lg bg-ui-raised px-3 py-2 disabled:opacity-50'
const states: Record<string,string> = {
    paused:'Paused. Check access and launch a fresh preview before enabling again.',
    failed:'Launch failed. Review history and disable before setting up again.',
    quota:'Waiting for deployment quota', unavailable:'Check failed. Retrying automatically.',
    closed:'Pull request closed. Preview stopped.', watching:'Watching', deploying:'Deployment claimed',
}

export default function GitPreviews({targets,sources,deployments,scope}: Pick<Services,'targets'|'sources'|'deployments'> & {scope?: string}) {
    const [watches,setWatches] = useState<Watch[] | null>(null)
    const [busy,setBusy] = useState(false)
    const [pulls,setPulls] = useState<Record<string,string>>({})
    const [error,setError] = useState('')
    const candidates = (targets || []).flatMap(vm=>{
        if ((scope && vm.name!==scope) || !vm.personal || !vm.manageable || vm.status!=='running' || !/^preview-[a-f0-9]{20}$/.test(vm.name)) return []
        const launch = deployments.filter(d=>d.vmName===vm.name).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt))[0]
        if (!launch || launch.status!=='running' || launch.accessPolicy!=='owner_only' || launch.startedBy!==launch.ownerId) return []
        const source = sources.find(s=>s.repositoryId===launch.repositoryId && s.id===launch.conversationId)
        if (!source?.owned || !source.deployable || source.gitlab || watches?.some(w=>w.vm===vm.name)) return []
        return [{deploymentId:launch.id,vm:vm.name,repo:source.name,branch:source.branch}]
    })

    async function refresh(change?: Candidate | Watch) {
        if (busy) return
        const pull = change && 'deploymentId' in change && pulls[change.vm] ? Number(pulls[change.vm]) : undefined
        if (pull !== undefined && (!Number.isSafeInteger(pull) || pull < 1)) return setError('Enter a positive pull request number.')
        if (change && 'deploymentId' in change && !window.confirm(
            'Allow anyone who can push to '+change.repo+' ('+change.branch+') to deploy code to '+change.vm+
            '? Future changes use your deployment quota. Only enable this for a trusted branch.' +
            (pull ? ' Closing PR #'+pull+' will stop this preview container. The VM will remain.' : '')
        )) return
        setBusy(true)
        setError('')
        try {
            if (change) {
                const result = 'id' in change
                    ? await aiClientRequest(path+'/'+encodeURIComponent(change.id),{method:'DELETE'})
                    : await aiClientRequest(path,{method:'POST',body:JSON.stringify({...change,pull,consent:true})})
                if (!result.ok) {
                    const info = await result.json().catch(()=>null)
                    setError(typeof info?.error==='string'?info.error:'Unable to update. Refresh to retry.')
                    return
                }
            }
            const response = await aiClientRequest(path,{method:'GET',cache:'no-store'})
            if (!response.ok) throw new Error()
            const data = await response.json()
            if (!Array.isArray(data?.previews)) throw new Error()
            setWatches(data.previews.filter((w: Watch)=>!scope || w.vm===scope))
        } catch {
            setWatches(null)
            setError('Unable to confirm Git preview settings. Refresh to check them.')
        } finally { setBusy(false) }
    }

    return <details onToggle={e=>{if (e.currentTarget.open && !watches) void refresh()}}>
        <summary className='flex cursor-pointer items-center gap-2 border-b border-ui-border py-3'>
            <GitBranch size={16}/> Automatic GitHub previews
        </summary>
        <div className='min-w-0 space-y-3 py-3 wrap-anywhere'>
            <p className='text-ui-muted'>Start with a private GitHub preview. We check for changes about every five minutes
                and deploy the latest branch to staging. Enabling skips the current revision.
                Add an open pull request number for a guarded single-service preview on the same repository.
                Closing it stops the container. Remove the VM separately when finished.</p>
            {watches?.map(w=><div key={w.id} className='flex flex-wrap items-center justify-between gap-2'>
                <div className='min-w-0 break-all'>
                    <p>{w.repo} · {w.branch}{w.pull_number ? ' · PR #'+w.pull_number : ''} → {w.vm}</p>
                    <p className='text-ui-muted'>{states[w.state] || w.state} · Last recorded {w.head.slice(0,8)}
                        {' · '}{new Date(w.checked_at).toLocaleString()}</p>
                </div>
                <button disabled={busy} className={action} onClick={()=>void refresh(w)}>Disable</button>
            </div>)}
            {watches && candidates.map(c=><div key={c.vm} className='flex flex-wrap items-center justify-between gap-2'>
                <p className='break-all'>{c.repo} · {c.branch} → {c.vm}</p>
                <label>PR number (optional) <input type='number' min={1} value={pulls[c.vm] || ''}
                    className='w-24 rounded bg-ui-raised px-2 py-1'
                    onChange={e=>setPulls({...pulls,[c.vm]:e.target.value})}/></label>
                <button disabled={busy} className={action} onClick={()=>void refresh(c)}>Enable</button>
            </div>)}
            {watches && !watches.length && !candidates.length && <p>No eligible previews yet.</p>}
            {error && <p role='alert'>{error}</p>}
            <button className={action} disabled={busy} onClick={()=>void refresh()}>{busy?'Checking…':'Refresh previews'}</button>
        </div>
    </details>
}
