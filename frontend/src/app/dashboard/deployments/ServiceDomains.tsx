import { suggestion } from '../applications/deliveryModel'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useWorkspace } from '@/components/organizations/workspaceProvider'
import { backendJsonRequest } from '@/utils/auth/backendJsonRequest'
import type { VmPublicService, VmPublicServicesResponse } from '@/utils/vms/fetch/publicServices'
import PublishedDomain from './PublishedDomain'

export type Publication = { id: string, serviceName: string, status: string, guestPort?: number, stackVersion?: string }
const button = 'rounded-md bg-ui-raised px-3 py-2 font-medium disabled:opacity-50'
const input = 'min-w-0 rounded-md border border-ui-border bg-ui-panel p-2'

export default function ServiceDomains({ name, deployment }: { name: string, deployment?: Publication }) {
    const workspace = useWorkspace()
    if (workspace.switching || workspace.unavailable) return <p>Waiting for workspace access…</p>
    return <Domains key={workspace.organizationId + String(workspace.loading)} name={name} deployment={deployment} interactive={!workspace.loading && !workspace.serviceAccount} />
}

function Domains({ name, deployment, interactive }: { name: string, deployment?: Publication, interactive: boolean }) {
    const stack = deployment?.stackVersion
    const [confirmation, confirm] = useState('')
    const [routes, setRoutes] = useState<VmPublicServicesResponse>()
    const [version, refresh] = useState(0)
    const [alias, setAlias] = useState(()=>deployment ? suggestion((stack ? 'stack-' : '')+deployment.serviceName,name) : '')
    const [port, setPort] = useState(deployment?.guestPort?.toString() ?? '')
    const [review, setReview] = useState(false)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const [created, setCreated] = useState('')
    const path = '/vm/' + encodeURIComponent(name) + '/public-services'
    useEffect(() => {
        const controller = new AbortController()
        const signal = controller.signal
        void backendJsonRequest<VmPublicServicesResponse>(path, {
            signal, cache: 'no-store', errorMessage: 'Routes unavailable.',
        }).then(result => {
            if (!Array.isArray(result.services)) throw Error()
            if (!signal.aborted) setRoutes(result)
        }).catch(() => { if (!signal.aborted) setError('Routes unavailable in this workspace.') })
        return () => controller.abort()
    }, [path, version])
    const hostname = alias + '.hanasand.com'
    const visible = routes?.services.filter(route=>!stack || (route.type==='http' && route.port===deployment?.guestPort))
    const confirmed = !stack || confirmation === hostname
    const conflict = alias === name.toLowerCase() || /^\d+-/.test(alias) || routes?.services.some(route => route.name === alias)
    const canManage = interactive && !!routes?.canManage
    async function publish() {
        if (!confirmed || !review || !canManage || busy || conflict) return
        setBusy(true)
        setError('')
        try {
            const endpoint = stack && deployment
                ? '/applications/'+encodeURIComponent(deployment.id)+'/publish/'+encodeURIComponent(name) : path
            const route = await backendJsonRequest<VmPublicService>(endpoint, {
                method: 'POST', body: JSON.stringify({ name: alias, port: Number(port), type: 'http',
                    ...(stack ? {version:stack,confirm:confirmation} : {}) }),
                errorMessage: 'Check the route list before trying again.',
            })
            if (route.hostname !== hostname || route.port !== Number(port) || route.type !== 'http' || !route.id) {
                throw Error('Could not confirm the route. Refresh before trying again.')
            }
            setCreated(route.id)
            setRoutes(old => old && { ...old, services: [route, ...old.services] })
            setAlias('')
        } catch (err) { setError(err instanceof Error ? err.message : 'Publication unavailable.') }
        finally {
            confirm('')
            setReview(false)
            setBusy(false)
        }
    }

    return <section className='grid min-w-0 gap-3 border-t border-ui-border pt-3'>
        <div className='flex flex-wrap items-center justify-between gap-2'>
            <h4 className='font-semibold'>{stack ? 'Stack websites · port '+port : 'Public websites · '+(routes?.hostname ?? name)}</h4>
            <button type='button' className='underline' disabled={busy || review || (!routes && !error)}
                onClick={() => { setRoutes(undefined); setCreated(''); setError(''); refresh(n => n + 1) }}>Refresh routes</button>
        </div>
        {error && <p role='alert' className='text-ui-danger'>{error}</p>}
        {!routes && !error && <p role='status'>Loading routes…</p>}
        {visible && !visible.length && <p>No public service routes yet.</p>}
        {routes && visible?.map(route => <PublishedDomain vmHostname={routes.hostname} key={route.id} route={route} path={path}
            created={created === route.id} canManage={canManage} />)}
        {canManage && !name.startsWith('preview-') && (!deployment || deployment.status === 'running') &&
            <details className='rounded-lg bg-ui-panel p-3'>
                <summary className='cursor-pointer font-semibold text-ui-primary'>Publish {deployment?.serviceName ?? 'a website'}{stack && ' stack'}</summary>
                <p className='my-2 leading-5'>Use an HTTP server listening on the VM network interface.
                    A service bound only to 127.0.0.1 cannot receive gateway traffic.</p>
                {review ? <div className='grid gap-3'>
                    <p className='wrap-anywhere'>Anyone can reach https://{hostname} over HTTPS.
                        The gateway forwards all paths to {name} on HTTP port {port}.
                        Protect private data and admin pages in the app before publishing.</p>
                    {stack && <label className='grid gap-1 wrap-anywhere'>Type {hostname} to publish this stack
                        <input autoCapitalize='none' autoComplete='off' className={input} value={confirmation}
                            onChange={e=>confirm(e.target.value)}/></label>}
                    <div className='flex gap-3'>
                        <button type='button' className={button} disabled={busy || !confirmed} onClick={publish}>
                            {busy ? 'Publishing…' : 'Publish publicly'}
                        </button>
                        <button type='button' disabled={busy} onClick={() => {confirm(''); setReview(false)}}>Edit</button>
                    </div>
                </div> : <form className='grid gap-2' onSubmit={e => {
                    e.preventDefault()
                    if (!conflict) { setReview(true); setError('') }
                }}>
                    <label className='grid gap-1'>Website name
                        <span className='flex items-center gap-1'>
                            <input required className={input + ' w-full'} placeholder='my-app' autoCapitalize='none'
                                maxLength={41} pattern='[a-z0-9](?:[a-z0-9\-]{0,39}[a-z0-9])?'
                                title='Use letters and numbers, with optional hyphens between them.'
                                value={alias} onChange={e => setAlias(e.target.value.toLowerCase())} />
                            .hanasand.com
                        </span>
                    </label>
                    {conflict && <p>Choose a different name. This one conflicts with a route or VM.</p>}
                    <label className='grid gap-1'>Guest HTTP port
                        <input className={input} type='number' readOnly={!!stack} required min={1} max={65535} value={port}
                            onChange={e => setPort(e.target.value)} />
                    </label>
                    <button className={button + ' w-fit'} disabled={conflict}>Review public access</button>
                </form>}
            </details>}
        <Link className='w-fit underline' href={'/vms/' + encodeURIComponent(name)}>Manage or remove VM routes ↗</Link>
    </section>
}
