'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { AskAboutResource } from '@/components/dashboard/AskAboutResource'
import { getHostOverview, getPowerImpact, type HostOverview, type ProfileSshKey } from '@/utils/sshKeys'
import { backendJsonRequest } from '@/utils/auth/backendJsonRequest'
import SshKeys from '@/components/profile/sshKeys'
import { HostPowerPreview } from '@/components/ai/chat/hostPowerPreview'
import HostConsole from '../console/pageClient'
import Updates from '../updates/pageClient'

type Identity = HostOverview['id']
type Sensor = { label: string, value: number | null, unit: string }
type Usage = { name?: string, path?: string, usedPercent: number | null }
type Snapshot = {
    sampledAt: string, cpuPercent: number | null, memoryPercent: number | null,
    storage?: Usage[], storageTargets?: Record<string, Usage>, temperatures?: Sensor[], power?: Sensor[], gpus?: Usage[]
}
type Metrics = { host?: Snapshot, hosts?: { ovhcloud?: Snapshot } }
const tabs = ['Overview', 'Details', 'Metrics', 'Updates', 'Access', 'Console']
const button = 'rounded-lg border border-ui-border px-3 py-2 text-sm hover:bg-ui-raised'

export default function HostDetails({ host, keys }: { host: Identity, keys: ProfileSshKey[] | null }) {
    const [tab, setTab] = useState('Overview')
    const [overview, setOverview] = useState<Awaited<ReturnType<typeof getHostOverview>>>()
    const [impact, setImpact] = useState<Awaited<ReturnType<typeof getPowerImpact>>>()
    const [snapshot, setSnapshot] = useState<Snapshot>()
    const [refresh, setRefresh] = useState(0)
    const [notice, setNotice] = useState('')
    const dialog = useRef<HTMLDialogElement>(null)
    const [consoleOpen, setConsoleOpen] = useState(false)
    useEffect(() => {
        let current = true
        setNotice('')
        const failed = (source: string) => {
            if (current) setNotice(old => old + source + ' unavailable. ')
        }
        void getHostOverview().then(data => { if (current) setOverview(data) }).catch(() => failed('Host details'))
        void getPowerImpact(host).then(data => { if (current) setImpact(data) }).catch(() => {
            if (current) setImpact(undefined)
            failed('Workload check')
        })
        void backendJsonRequest<Metrics>('/metrics', { cache: 'no-store', errorMessage: 'Telemetry unavailable.' })
            .then(data => {
                if (current) setSnapshot(host === 'inspur' ? data.host : data.hosts?.ovhcloud)
            }).catch(() => failed('Telemetry'))
        return () => { current = false }
    }, [host, refresh])
    const row = overview?.hosts.find(item => item.id === host)
    return <section className='space-y-5 text-ui-text'>
        <Link className='text-sm text-ui-muted' href='/system/hosts'>← Hosts</Link>
        <header className='flex items-center gap-4'>
            <h1 className='text-xl font-semibold'>{row?.name || host}</h1>
            <span>{row?.status}</span>
            <button className={button} onClick={() => setRefresh(n => n + 1)}>Refresh</button>
        </header>
        <nav aria-label='Host sections' className='flex flex-wrap gap-2'>
            {tabs.map(label => <button key={label} aria-current={tab === label}
                className={button + (tab === label ? ' bg-ui-raised font-semibold' : '')}
                onClick={() => {
                    if (label === 'Console') { setConsoleOpen(true); dialog.current?.showModal() }
                    else setTab(label)
                }}>{label}</button>)}
        </nav>
        {notice && <p role='status'>{notice}</p>}
        {tab === 'Overview' && <>
            <p>CPU {percent(snapshot?.cpuPercent)} · Memory {percent(snapshot?.memoryPercent)}</p>
            <div className='flex flex-wrap items-center gap-4'>
                <Link className='text-sm font-semibold text-ui-primary hover:underline' href={`/vms?host=${encodeURIComponent(host)}`}>
                    View virtual machines on this host ↗
                </Link>
                <AskAboutResource question='What should I investigate on this host and its workloads next?'
                    facts={{ host: row?.name || host, status: row?.status,
                        cpu: snapshot?.cpuPercent ?? undefined, memory: snapshot?.memoryPercent ?? undefined }} />
            </div>
            {impact && <div className='grid gap-3 md:grid-cols-2'>
                {['reboot', 'poweroff'].map(action => <HostPowerPreview key={action}
                    data={{ ...impact, host: { id: host }, action, confirmationRequired: true }} />)}
            </div>}
        </>}
        {tab === 'Details' && row && <dl className='space-y-3'>
            {Object.entries({ Address: row.address, Hostname: row.hostname, 'SSH user': row.username, OS: row.operatingSystem })
                .map(([label, value]) => <div key={label}>
                    <dt className='text-ui-muted'>{label}</dt><dd>{value || 'Unavailable'}</dd></div>)}
        </dl>}
        {tab === 'Metrics' && (snapshot ? <MetricsView sample={snapshot} /> : <p>Waiting for telemetry…</p>)}
        {tab === 'Updates' && <Updates fixedHost={host === 'ovh' ? 'ovhcloud' : 'inspur'} />}
        {tab === 'Access' && <>
            <h2 className='font-semibold'>SSH access</h2>
            {overview?.users.map(user => <p key={user.id}>{user.name} · {user.keyCount} keys</p>)}
            <SshKeys initialKeys={keys} />
        </>}
        <dialog ref={dialog} onClose={() => setConsoleOpen(false)}
            className='m-auto h-[90dvh] w-[95vw] rounded-xl bg-ui-canvas p-4 text-ui-text backdrop:bg-black/60'>
            <button className={button} onClick={() => dialog.current?.close()}>Close console</button>
            {consoleOpen && <HostConsole initialHost={host} />}
        </dialog>
    </section>
}

function percent(value?: number | null) {
    return typeof value === 'number' ? value.toFixed(1) + '%' : 'Unavailable'
}

function MetricsView({ sample }: { sample: Snapshot }) {
    const usage = [...(sample.storage || []), ...Object.values(sample.storageTargets || {}), ...(sample.gpus || [])]
    return <div className='space-y-3'>
        <time>{new Date(sample.sampledAt).toLocaleString()}</time>
        <p>CPU {percent(sample.cpuPercent)} · Memory {percent(sample.memoryPercent)}</p>
        {usage.map((item, i) => <p key={i}>{item.name || item.path} · {percent(item.usedPercent)}</p>)}
        {[...(sample.temperatures || []), ...(sample.power || [])].map((item, i) =>
            <p key={i}>{item.label} · {item.value === null ? 'Unavailable' : item.value + item.unit}</p>)}
    </div>
}
