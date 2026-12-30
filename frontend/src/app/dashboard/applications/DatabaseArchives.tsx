'use client'

import {useRef, useState} from 'react'
import {backendJsonRequest} from '@/utils/auth/backendJsonRequest'

type Settings={
    identity: string
    archiveReady: boolean
    policy?: {enabled: boolean, archive: boolean, retention: number, last_success?: string, note: string}
}
const button='min-h-10 rounded-lg border border-ui-border px-3 font-medium disabled:opacity-50'
export default function DatabaseArchives({vm}: {vm: string}) {
    const [settings,set]=useState<Settings>()
    const [typed,type]=useState('')
    const [message,show]=useState('')
    const [busy,wait]=useState(false)
    const pending=useRef(false)
    const policy=settings?.policy
    const active=policy?.archive && policy.enabled
    const retention=policy?.retention ?? 3
    async function refresh(enable=false) {
        if (pending.current || (enable && (!settings?.archiveReady || typed!==vm || active))) return
        pending.current=true
        wait(true)
        show('')
        const path='/vm/'+encodeURIComponent(vm)+'/backups'
        const load=()=>backendJsonRequest<Settings>(path,{cache:'no-store',errorMessage:'Check VM availability.'})
        try {
            const current=await load()
            if (enable) {
                if (!current.archiveReady || current.identity!==settings?.identity ||
                    JSON.stringify(current.policy)!==JSON.stringify(policy)) throw Error()
                await backendJsonRequest(path,{method:'PUT',cache:'no-store',errorMessage:'Unable to confirm policy.',
                    body:JSON.stringify({action:'policy',identity:current.identity,confirmation:typed,
                        enabled:true,archive:true,retention})})
                const result=await load()
                if (result.identity!==current.identity || !result.policy?.enabled ||
                    !result.policy.archive || result.policy.retention!==retention) throw Error()
                set(result)
                show('Daily VM archives enabled. Check the timestamp after the first successful run.')
            } else set(current)
        } catch {
            set(undefined)
            show('Archive settings unconfirmed. Refresh before trying again.')
        } finally {
            pending.current=false
            type('')
            wait(false)
        }
    }
    return <section className='grid gap-2 rounded-lg border border-ui-border p-3'>
        <strong>Separate VM archives</strong>
        <p>Daily LXD archives include the entire VM, credentials and any database copies present at capture.
            The archive volume is outside the VM on this host.
            These are separate from database backups and do not provide off-site or continuous recovery.</p>
        <button type='button' disabled={busy} className={button} onClick={()=>void refresh()}>Check VM archives</button>
        {settings && <>
            <p>{active?'Enabled':'Not enabled'} · {policy?.note || 'No active schedule'}</p>
            {active && <p>Last successful archive
                · {policy?.last_success?new Date(policy.last_success).toLocaleString():'None reported'}</p>}
            {!settings.archiveReady && <p>Separate archive storage is unavailable or below the free space requirement.</p>}
            {settings.archiveReady && !active && <>
                <p>Enable daily snapshots and separate archives for the entire VM. Keep {retention} of each.
                    Older daily copies are pruned after success.</p>
                <label>Type {vm} to confirm<input className='block w-full rounded-lg border border-ui-border bg-ui-panel p-2'
                    autoComplete='off' value={typed} disabled={busy} onChange={e=>type(e.target.value)}/></label>
                <button type='button' disabled={busy || typed!==vm} className={button}
                    onClick={()=>void refresh(true)}>Enable VM archives</button>
            </>}
            <p>Change retention or disable archives in VM backup settings.</p>
        </>}
        {message && <p role='status'>{message}</p>}
    </section>
}
