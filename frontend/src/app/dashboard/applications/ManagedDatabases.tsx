'use client'

import { useEffect, useRef, useState } from 'react'
import DatabaseArchives from './DatabaseArchives'
import { useWorkspace } from '@/components/organizations/workspaceProvider'
import { backendJsonRequest } from '@/utils/auth/backendJsonRequest'
import type { Operation } from '../activity/operations'

type Engine = 'postgres' | 'redis'
type Action = 'create' | 'status' | 'backup' | 'restore' | 'reveal' | 'start' | 'schedule' | 'pause' | 'rotate'
type Result = {state: 'absent'|'ready'|'offline', network: string, backups: string[], password?: string,
    interrupted?: boolean, policy?: {enabled: boolean, note: string, last?: string}}
const labels = {create:'Create database', status:'Check status', backup:'Back up now', restore:'Restore',
    reveal:'Show credentials', start:'Start', rotate:'Rotate credentials',
    schedule:'Schedule daily copies', pause:'Pause daily copies'}
const button = 'min-h-10 rounded-lg border border-ui-border px-3 font-medium disabled:opacity-50'
const stamp = (id: string) => new Date(Number(id.split('-')[1])).toLocaleString()

export default function ManagedDatabases({app}: {app: Operation}) {
    const ws=useWorkspace()
    if (ws.loading || ws.switching || ws.unavailable || ws.serviceAccount || ws.organizationId || ws.organizationName ||
        app.vmName.startsWith('preview-')) return null
    return <Panel key={app.id} app={app}/>
}

function Panel({app}: {app: Operation}) {
    const [engine,select]=useState<Engine>('postgres')
    const [data,setData]=useState<Result>()
    const [review,setReview]=useState<{action: Action,snapshot?: string}>()
    const [typed,type]=useState('')
    const [notice,message]=useState('')
    const [busy,pending]=useState(false)
    const expanded=useRef(false)
    const active=useRef<AbortController|null>(null)
    const phrase=review?.action+' '+engine+' '+app.vmName+'/'+app.serviceName
    const pg=engine==='postgres'
    function hide() {
        setData(old=>old && {...old,password:undefined})
    }
    useEffect(()=>()=>active.current?.abort(),[])
    useEffect(()=>{
        if (!data?.password) return
        const timer=setTimeout(hide,30000)
        document.addEventListener('visibilitychange',hide)
        return ()=>{clearTimeout(timer); document.removeEventListener('visibilitychange',hide)}
    },[data?.password])

    async function run(action: Action) {
        if (active.current || (action!=='status' && (review?.action!==action || typed!==phrase))) return
        const controller=new AbortController()
        active.current=controller
        pending(true)
        hide()
        message('')
        setReview(undefined)
        type('')
        try {
            const result=await backendJsonRequest<Result>('/service-console/'+encodeURIComponent(app.id)+'/databases',{
                method:'POST',cache:'no-store',signal:controller.signal,
                body:JSON.stringify({engine,action,confirm:typed,snapshot:review?.snapshot}),
                errorMessage:'Database operation unconfirmed.',
            })
            if (controller.signal.aborted) return
            if (!Array.isArray(result.backups) || !['absent','offline','ready'].includes(result.state)) throw Error()
            setData({...result,password:action==='reveal' && expanded.current && !document.hidden ? result.password : undefined})
            if (action==='rotate') message('Password changed. Refresh credentials and recreate clients before reconnecting.')
            if (action==='backup' || action==='restore') message('Database is responding. Verify application data before resuming writes.')
        } catch {
            if (!controller.signal.aborted) {
                setData(undefined)
                message('Could not confirm the result. Check status and private VM access before retrying.')
            }
        } finally {
            pending(false)
            active.current=null
        }
    }
    function prepare(action: Action,snapshot?: string) {
        hide()
        type('')
        message('')
        setReview({action,snapshot})
    }
    return <details id='managed-databases' className='min-w-0 rounded-xl border border-ui-border p-4' onToggle={e=>{
        expanded.current=e.currentTarget.open
        if (!e.currentTarget.open) {hide(); setReview(undefined); type('')}
    }}>
        <summary className='cursor-pointer font-medium'>Managed databases</summary>
        <div className='mt-4 grid gap-3'>
            <p className='text-ui-muted'>Independent storage for {app.serviceName} on {app.vmName}.
                Each database runs privately in Docker with up to one CPU and 512 MiB of RAM. No public port.</p>
            <div className='flex flex-wrap gap-2'>
                <select className={button+' bg-ui-panel'} aria-label='Database engine' value={engine} disabled={busy}
                    onChange={e=>{select(e.target.value as Engine); setData(undefined); setReview(undefined); type(''); message('')}}>
                    <option value='postgres'>PostgreSQL 16</option><option value='redis'>Redis 7.4</option>
                </select>
                <button type='button' className={button} disabled={busy} onClick={()=>void run('status')}>Check status</button>
            </div>
            {busy && <p role='status'>Waiting for the VM. An image download may take two minutes.</p>}
            {notice && <p role='status'>{notice}</p>}
            {data && <>
                <p>{pg?'PostgreSQL':'Redis'} · {data.state==='absent'?'Not provisioned':data.state==='ready'?'Ready':'Offline'}</p>
                {!review && !busy && <div className='flex flex-wrap gap-2'>
                    {(data.state==='absent'?['create'] as const:data.state==='offline'?['start'] as const:
                        ['backup','reveal'] as const).map(action=>
                        <button type='button' key={action} className={button} onClick={()=>prepare(action)}>{labels[action]}</button>)}
                </div>}
                {data.state!=='absent' && <>
                    <p className='wrap-anywhere text-ui-muted'>Private network {data.network}
                        · {pg?'postgres:5432 · User and database postgres':
                            'redis:6379 · Database 0'}.
                        Select this managed database in the application deployment to connect.</p>
                    <p className='text-ui-muted'>Backups stop the database briefly.
                        The latest three copies stay on this VM and share its disk.
                        Copies support up to 8 GiB, subject to available disk space and the two-minute copy deadline.
                        Only listed points can be restored. Keep a separate off-machine backup.</p>
                    <p>{data.policy?.enabled?'Daily database copies enabled':'Manual database copies'}
                        · {data.policy?.note || 'No schedule'}</p>
                    {data.policy?.last && <p>Last scheduled copy · {new Date(data.policy.last).toLocaleString()}</p>}
                    {data.interrupted && <p>Credential change interrupted. Use Rotate credentials to recover the
                        previous password, then refresh status.</p>}
                    {!busy && !review && <div className='flex flex-wrap gap-2'>
                        {data.policy?.enabled?<button type='button' className={button}
                            onClick={()=>prepare('pause')}>Pause daily copies</button>:
                            data.state==='ready' && <button type='button' className={button}
                                onClick={()=>prepare('schedule')}>Schedule daily copies</button>}
                        {(data.state==='ready' || data.interrupted) && <button type='button' className={button}
                            onClick={()=>prepare('rotate')}>Rotate credentials</button>}
                    </div>}
                    {data.backups.map(snapshot=><div key={snapshot} className='flex flex-wrap items-center justify-between gap-2'>
                        <span>{stamp(snapshot)}</span>
                        <button type='button' className={button} disabled={busy || !!review}
                            onClick={()=>prepare('restore',snapshot)}>Restore</button>
                    </div>)}
                </>}
                {data.password && <div className='grid gap-2'>
                    <p>Private connection URL · Hidden after 30 seconds</p>
                    <code className='select-all wrap-anywhere'>{pg?'postgresql://postgres:'+data.password+'@postgres:5432/postgres':
                        'redis://:'+data.password+'@redis:6379/0'}</code>
                    <button type='button' className={button} onClick={hide}>Hide credentials</button>
                </div>}
            </>}
            {review && <form className='grid gap-2' onSubmit={e=>{e.preventDefault(); void run(review.action)}}>
                {review.snapshot && <p>Restore {stamp(review.snapshot)}? This replaces current data and loses later changes.
                    Pause application writes and create a fresh backup first.</p>}
                {review.action==='rotate' && <p>Disconnect all application containers from the database network first.
                    This restarts the database and invalidates the old password.
                    Recreate clients with the updated URL.</p>}
                {review.action==='schedule' && <p>Start daily copies at the next scheduler check.
                    Each backup briefly stops the database. Awake VMs only.
                    Existing manual copies share the three-copy retention limit.</p>}
                {review.action==='reveal' && <p>Anyone with this URL and network access can administer the database.</p>}
                <label>Type <code className='wrap-anywhere'>{phrase}</code> to confirm
                    <input className='mt-2 block w-full rounded-lg border border-ui-border bg-ui-panel p-2' autoComplete='off' spellCheck={false}
                        value={typed} onChange={e=>type(e.target.value)}/></label>
                <div className='flex gap-2'>
                    <button className={button} disabled={busy || typed!==phrase}>{labels[review.action]}</button>
                    <button className={button} type='button' onClick={()=>{setReview(undefined); type('')}}>Cancel</button>
                </div>
            </form>}
            <DatabaseArchives vm={app.vmName}/>
        </div>
    </details>
}
