'use client'

import ReportConnections from './reportConnections'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useWorkspace } from '@/components/organizations/workspaceProvider'
import type { DeliveryRow, WebhookDestination } from '@/app/organizations/types/delivery'

const button = 'rounded-lg bg-ui-raised px-3 py-2 hover:underline disabled:opacity-50'
const field = 'min-w-0 rounded-lg border border-ui-border bg-ui-panel p-2'

export default function Destinations() {
    const workspace = useWorkspace()
    const id = workspace.organizationId
    const role = workspace.organizations.find(org=>org.id===id)?.role
    return <main className='mx-auto max-w-3xl space-y-6 px-5 py-10 text-sm'>
        <Link className='underline' href='/notifications'>Notifications</Link>
        <h1 className='text-3xl font-semibold tracking-tight'>Integrations</h1>
        <Link className='block underline' href='/findings/actions'>Manage Slack, verified email and delivery tests →</Link>
        {id && !workspace.switching && <ReportConnections key={id} id={id} name={workspace.organizationName} />}
        {!id ? <p>Switch to an <Link href='/organizations' className='underline'>organization</Link> to manage its alert destinations.
            <Link href='/activation' className='underline'>Set up a workspace</Link></p>
            : <Panel key={id} id={id} name={workspace.organizationName}
                editable={!workspace.switching && !workspace.serviceAccount && ['owner','admin','content'].includes(role || '')}/>}
    </main>
}

function isDiscordWebhook(url: URL) {
    return /(^|\.)discord(?:app)?\.com$/i.test(url.hostname) && /^\/api\/webhooks\/[^/]+\/[^/]+\/?$/.test(url.pathname)
}

async function get(url: string, signal: AbortSignal) {
    const response = await fetch(url,{cache:'no-store',signal})
    if(!response.ok) throw Error()
    return response.json()
}

export function Panel({id,name,editable}: {id: string,name: string,editable: boolean}) {
    const base = '/api/organizations/'+encodeURIComponent(id)+'/webhooks'
    const [revision,refresh] = useState(0)
    const [hooks,setHooks] = useState<WebhookDestination[] | null>()
    const [history,setHistory] = useState<DeliveryRow[] | null>()
    const [message,notify] = useState('')
    const [busy,setBusy] = useState(false)
    useEffect(()=>{
        const controller = new AbortController()
        const signal = controller.signal
        void get(base,signal).then(data=>{
            const rows = data.destinations ?? data.webhooks
            if (!signal.aborted) setHooks(Array.isArray(rows)?rows:null)
        }).catch(()=>{ if(!signal.aborted) setHooks(null) })
        void get('/api/findings/webhooks/deliveries?organizationId='+encodeURIComponent(id),signal).then(data=>{
            if (!signal.aborted) setHistory(Array.isArray(data.deliveries)?data.deliveries:null)
        }).catch(()=>{ if(!signal.aborted) setHistory(null) })
        return ()=>controller.abort()
    },[base,id,revision])

    async function change(body: Record<string,string>,hook?: WebhookDestination,form?: HTMLFormElement) {
        if (busy || !editable) return
        if (body.status==='active' && !window.confirm('Enable future alert delivery to '+hook?.name+' for '+name+'?')) return
        setBusy(true)
        notify('')
        try {
            const response = await fetch(base+(hook?'/'+encodeURIComponent(hook.id):''),{
                method:hook?'PATCH':'POST', headers:{'content-type':'application/json'},body:JSON.stringify(body),
            })
            if(!response.ok) {
                notify(response.status===403?'Permission denied.':
                    response.status===409?'This destination already exists.':'Could not save. Check the destination and your permissions.')
                return
            }
            form?.reset()
            notify('Destination saved.')
            setHooks(undefined)
            refresh(n=>n+1)
        } catch { notify('Unable to confirm the change. Refresh before retrying.') }
        finally { setBusy(false) }
    }

    return <>
        <div className='flex justify-between gap-3'>
            <h2 className='text-lg font-medium'>{name} · Finding alerts</h2>
            <button className={button} disabled={busy} onClick={()=>refresh(n=>n+1)}>Refresh</button>
        </div>
        {editable ? <form autoComplete='off' onSubmit={event=>{
            event.preventDefault()
            const form = event.currentTarget
            const data = new FormData(form)
            const endpointUrl = String(data.get('endpoint')).trim()
            let endpoint: URL
            try { endpoint = new URL(endpointUrl) } catch { notify('Enter a valid HTTPS endpoint.'); return }
            if (endpoint.username || endpoint.password || endpoint.protocol !== 'https:') {
                notify('Use an HTTPS endpoint without embedded credentials.')
                return
            }
            if (endpoint.hostname === 'hooks.slack.com' || endpoint.href === 'https://hanasand.com/alerts/inbox') {
                notify('Use the Slack or verified email settings above for this destination.')
                return
            }
            if (data.get('kind') === 'discord' && !isDiscordWebhook(endpoint)) {
                notify('Enter a Discord webhook address.')
                return
            }
            void change({name:String(data.get('name')).trim(),endpointUrl,
                status:'paused',kind:String(data.get('kind'))},undefined,form)
        }}>
            <fieldset disabled={busy || !hooks} className='grid gap-3 rounded-xl border border-ui-border p-4'>
                <legend className='px-1 font-medium'>Add destination</legend>
                <input name='name' required maxLength={120} className={field} placeholder='Name' aria-label='Destination name'/>
                <select name='kind' aria-label='Type' className={field}>
                    <option value='webhook'>Webhook</option><option value='discord'>Discord</option></select>
                <input name='endpoint' type='password' required pattern='https://.+' autoComplete='new-password'
                    aria-label='HTTPS endpoint' placeholder='HTTPS endpoint' className={field}/>
                <p className='text-ui-muted'>New destinations start paused. Enable only approved recipients of finding data.</p>
                <button className={button+' justify-self-start'}>Save paused destination</button>
            </fieldset>
        </form> : <p>Organization editors manage alert destinations.</p>}
        <p role='status'>{message}</p>
        {hooks===undefined?'Loading destinations…':hooks===null?'Destinations unavailable.':!hooks.length?'No destinations yet.':
            hooks.map(hook=><div key={hook.id} className='flex items-center justify-between gap-3 border-b border-ui-border pb-4'>
                <div className='min-w-0 wrap-break-word'><strong>{hook.name}</strong>
                    <p>{hook.endpointHint?.startsWith('https://hooks.slack.com/') ? 'Slack'
                        : hook.endpointHint === 'https://hanasand.com/alerts/inbox' ? 'Email' : hook.kind} · {hook.status}</p></div>
                {editable && (hook.status==='active'||hook.status==='paused') &&
                    <button className={button} disabled={busy}
                        onClick={()=>void change({status:hook.status==='active'?'paused':'active'},hook)}>
                        {hook.status==='active'?'Pause':'Enable'}
                    </button>}
            </div>)}
        <h2 className='text-lg font-medium'>Delivery history</h2>
        {history===undefined?'Loading history…':history===null?'Delivery history unavailable.':
            !history.length?'No delivery attempts recorded.':
                history.map(row=><div key={row.id} className='flex flex-wrap justify-between gap-2 border-b border-ui-border pb-3'>
                    <span>{hooks?.find(hook=>hook.id===(row.destinationId || row.webhookDestinationId))?.name ||
                    'Destination unavailable'}</span>
                    <span>{row.dryRun?'Dry run':row.status} {row.httpStatus}</span>
                    <span className='text-ui-muted'>{row.attemptedAt || row.createdAt}</span>
                </div>)}
    </>
}
