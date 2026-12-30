import { useState } from 'react'
import { aiClientRequest } from '@/utils/ai/client'

type Saved = {
    id: string, variable_names: string[] | null, expires: string | null,
    scope: { source: string, vm: string, branch: string, environment: string, created: string, conversation: string }
}

export default function SavedTargets() {
    const [rows, setRows] = useState<Saved[]>([])
    const [error, fail] = useState(false)
    const [busy, pending] = useState(false)
    async function refresh(key?: string) {
        if (busy || (key && !confirm('Revoke CI and erase saved values? Running services retain their values.'))) return
        pending(true)
        fail(false)
        try {
            const request = async (action: string) => {
                const response = await aiClientRequest('/ai/service-settings', {method:'POST',body:JSON.stringify({action,key})})
                if (!response.ok) throw Error()
                return response.json()
            }
            if (key) await request('remove')
            setRows((await request('list')).targets)
        } catch { fail(true) }
        finally { pending(false) }
    }
    return <details id='saved-access' className='border-b border-ui-border py-3'
        onToggle={event=>{if (event.currentTarget.open) void refresh()}}>
        <summary className='cursor-pointer'>Manage saved deployment access</summary>
        <p className='py-3 text-xs'>Save variables or issue a CI token in New deployment. Remove access here even after a VM stops.</p>
        {busy ? <p>Checking…</p> : error ? <button onClick={()=>void refresh()}>Unable to confirm settings. Retry</button>
            : !rows.length ? <p>No saved targets.</p> : rows.map(({id,scope,variable_names,expires})=>
                <div key={id} className='grid gap-2 border-t border-ui-border py-3 text-xs wrap-anywhere'>
                    <p>{scope.source} · {scope.branch} → {scope.vm} · {scope.environment}</p>
                    <p>VM created {scope.created} · Conversation {scope.conversation}</p>
                    <p>{variable_names?.join(', ') || 'No variables'} ·{' '}
                        {expires ? 'CI expires ' + new Date(expires).toLocaleString() : 'No CI'}</p>
                    <button className='w-fit underline' onClick={()=>void refresh(id)}>Revoke access and erase values</button>
                </div>)}
    </details>
}
