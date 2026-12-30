import { appLink } from '../applications/links'
import Link from 'next/link'
import { useState } from 'react'
import { monitorFor, stamp, useServiceData } from './serviceData'
import type { Operation } from './operations'
import ServiceResources from '../deployments/ServiceResources'
import ServiceIncident from './serviceIncident'

export default function ServiceOverview({ targets, selected, clear, application }: {
    targets: Operation[], selected?: Operation, clear?: () => void, application?: boolean
}) {
    const { data, reload } = useServiceData()
    const [search, setSearch] = useState('')
    const services = targets.filter(t => [t.repo, t.serviceName, t.vmName].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
    const current = selected && data?.releases?.releases.find(r => r.live && r.status === 'current'
        && r.vm_name === selected.vmName && r.service_name === selected.serviceName)
    const rollback = selected && data?.releases?.rollbacks?.find(r => r.deployment === selected.id)
    const machine = data?.policies?.scaling.find(rule => rule.name === selected?.vmName)
    const backup = data?.policies?.backup.find(rule => rule.name === selected?.vmName)
    const monitor = selected && monitorFor(selected, data?.monitors)
    return <>
        <div className='flex flex-wrap items-center gap-3 text-xs'>
            <Link href='/automation' className='underline'>Automation center</Link>
            <Link href='/infrastructure' className='underline'>Infrastructure</Link>
            <button type='button' className='ml-auto underline' disabled={!data} onClick={reload}>
                {data ? 'Refresh status' : 'Loading status…'}
            </button>
        </div>
        {data && (!data.policies || !data.monitors || !data.releases || !data.previews) &&
            <p role='status' className='text-xs text-ui-muted'>Some status sources are unavailable. Refresh to retry.</p>}
        {selected ? <>
            {application ? null : clear ? <button type='button' onClick={clear} className='w-fit text-xs underline'>← All services</button>
                : <Link className='w-fit text-xs underline' href='/agent-activity'>← All services</Link>}
            {!application && <h3 className='text-lg font-semibold wrap-anywhere'>{selected.serviceName} · {selected.vmName}</h3>}
            <div className='grid gap-3 rounded-lg bg-ui-panel p-3 text-xs sm:grid-cols-2'>
                <div>Launch · {selected.status}<p className='text-ui-muted'>{stamp(selected.updatedAt)}</p></div>
                <div>HTTPS · {monitor?.lastStatus || (data?.monitors ? 'No matched result' : 'Unknown')}
                    {monitor && <p className='text-ui-muted'>{stamp(monitor.lastCompletedAt)}</p>}</div>
                <div>CPU autoscaling · {machine?.enabled ? machine.minimum + '–' + machine.maximum + ' vCPU'
                    : data?.policies ? 'Off' : 'Unknown'}</div>
                <div>Last backup · {backup ? stamp(backup.last_success) : data?.policies ? 'No policy' : 'Unknown'}</div>
                {current && <div className='wrap-anywhere'>{current.environment} · {current.branch}
                    {' · '}{current.revision?.slice(0, 10)} · {current.status}</div>}
                {rollback && <div>Automatic rollback · {rollback.state} · {stamp(rollback.updated_at)}</div>}
                <Link className='underline' href={(application ? '' : appLink(selected))+'#release-controls'}>Review release and approve rollback ↗</Link>
            </div>
            <div id='domains' className='scroll-mt-20 space-y-3'><ServiceResources deployment={selected} key={selected.vmName} name={selected.vmName} monitor={monitor}/></div>
            <ServiceIncident key={selected.id} target={selected} monitor={monitor} />
        </> : <>
            {targets.length > 4 && <input className='rounded-lg bg-ui-panel p-2' aria-label='Filter services' value={search}
                onChange={e => setSearch(e.target.value)} placeholder='Filter by service, VM or repository' />}
            <div className='divide-y divide-ui-border'>
                {services.map(t => {
                    const check = monitorFor(t, data?.monitors)
                    const recovery = data?.policies?.recovery.find(p => p.deployment === t.id)
                    const watch = data?.previews?.previews.find(p => p.vm === t.vmName)
                    return <Link key={t.id} href={'/agent-activity?service=' + encodeURIComponent(t.id)}
                        className='flex flex-wrap items-center justify-between gap-2 rounded-md px-1 py-3 hover:bg-ui-panel'>
                        <span className='min-w-0 wrap-anywhere'><strong>{t.serviceName}</strong> · {t.vmName}
                            <span className='block text-xs text-ui-muted'>{t.repo || 'Repository unavailable'} · {stamp(t.updatedAt)}</span>
                        </span>
                        <span className='text-xs'>Launch · {t.status}
                            {check && ' · HTTPS ' + (check.lastStatus || 'pending')}
                            {watch && ' · Git ' + watch.state}
                            {recovery && ' · Recovery ' + (recovery.enabled ? recovery.outcome : 'off')} ↗</span>
                    </Link>
                })}
                {!services.length && <p>No matching services.</p>}
            </div>
        </>}
    </>
}
