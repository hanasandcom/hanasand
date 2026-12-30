'use client'

import {useState} from 'react'
import Link from 'next/link'
import {Activity, Database, Boxes, ScrollText, Globe, History, Bell, GitBranch, HardDrive, Server} from 'lucide-react'
import ApplicationOverview from './ApplicationOverview'
import ApplicationTraffic from './ApplicationTraffic'
import { ChartNoAxesCombined } from 'lucide-react'
import Delivery, {type DeliveryInput} from './Delivery'
import SetupProgress from './SetupProgress'
import ManagedDatabases from './ManagedDatabases'
import ApplicationOperations from './ApplicationOperations'
import type {Operation} from '../activity/operations'
import ApplicationComposer from './ApplicationComposer'
import ServiceOverview from '../activity/serviceOverview'
import ReleaseControls from '../deployments/ReleaseControls'
import {appKey, appLink} from './links'

export default function Applications({apps, selected, connected, input}: {apps: Operation[], selected: string, connected: boolean, input: DeliveryInput}) {
    const [search, setSearch] = useState('')
    const matches = apps.filter(a => [a.serviceName, a.vmName, a.repo].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
    const app = apps.find(a => appKey(a) === selected)
    if (selected && !app) return <p role='status'>Application unavailable in this workspace.</p>
    if (!app) return <>
        <SetupProgress apps={apps} connected={connected}/>
        {!apps.length ? <p>Deploy your first repository to see its health, domains and release history here.</p>
            : <input type='search' aria-label='Find an application' placeholder='Find an application, repository or server'
                className='w-full rounded-xl border border-ui-border bg-ui-panel p-3' value={search} onChange={e=>setSearch(e.target.value)}/>}
        {!!apps.length && !matches.length && <p>No matching applications.</p>}
        <div className='grid gap-2 grid-cols-[repeat(auto-fit,minmax(min(100%,20rem),1fr))]'>{matches.map(a =>
            <Link key={appKey(a)} href={appLink(a)}
                className='min-w-0 space-y-1 border-b border-ui-border px-2 py-3 wrap-anywhere hover:bg-ui-raised'>
                <h2 className='flex items-center gap-2 text-base font-medium'><Boxes size={20}/>{a.serviceName}</h2>
                <p>{a.vmName}{a.repo && ' · '+a.repo}</p>
                <p className='flex items-center gap-2 text-ui-muted'><Activity size={16}/> Latest launch · {a.status}</p>
                {a.website ? <p>{a.website}</p> : a.endpoint && <p>{new URL(a.endpoint).host}</p>}
            </Link>)}</div>
    </>
    const actions = [
        [Globe, 'Domains', '#domains'], [History, 'Releases & rollback', '#release-controls'],
        [ChartNoAxesCombined, 'Traffic', '#application-traffic'], [Activity, 'Metrics', '#application-metrics'],
        [ScrollText, 'Logs', '#application-logs'], [Server, 'Server', '/vms/'+encodeURIComponent(app.vmName)],
        [GitBranch, 'Delivery', '#delivery'], [HardDrive, 'Backups', '#application-backups'],
        [Boxes, 'Containers', '#compose'], [Database, 'Databases', '#managed-databases'], [Bell, 'Alerts', '/notifications'],
    ] as const
    return <>
        <ApplicationOverview key={app.id} app={app} input={input}/>
        <nav aria-label='Application tools' className='flex flex-wrap gap-2'>
            {actions.map(([Icon, label, href]) => <Link key={label} href={href}
                onClick={event=>{
                    if (!href.startsWith('#') || event.metaKey || event.ctrlKey || event.shiftKey) return
                    const panel = document.getElementById(href.slice(1))
                    if (panel instanceof HTMLDetailsElement) panel.open = true
                }}
                className='flex items-center gap-2 rounded-lg px-2 py-2 hover:bg-ui-raised'><Icon size={16}/>{label}</Link>)}
        </nav>
        <ApplicationTraffic key={app.id+'-traffic'} app={app}/>
        <Delivery key={app.id} app={app} input={input}/>
        <ApplicationOperations key={'ops-'+app.id} app={app}/>
        <ServiceOverview targets={apps} selected={app} application/>
        <ManagedDatabases app={app}/>
        <ApplicationComposer app={app}/>
        <ReleaseControls scope={app}/>
    </>
}
