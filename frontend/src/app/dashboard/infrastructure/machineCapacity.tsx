import Autoscaling from './autoscaling'
import { useEffect, useState } from 'react'
import { backendJsonRequest } from '@/utils/auth/backendJsonRequest'
import { useWorkspace } from '@/components/organizations/workspaceProvider'
import { formatMegabytes } from '@/utils/vms/metricPresentation'
import type { VmPublicServicesResponse } from '@/utils/vms/fetch/publicServices'
import { capacityPlan, canProvision, networkAddress } from './capacity'
import ReplicaGuide from './replicaGuide'
import ProvisionMachine from './provisionMachine'

import { forecast } from './forecast'

type Snapshot = { trend: ReturnType<typeof forecast>, vm: VM, routes: number | null, plan: ReturnType<typeof capacityPlan> }

export default function MachineCapacity({ name }: { name: string }) {
    const workspace = useWorkspace()
    if (workspace.loading || workspace.switching || workspace.unavailable || (!workspace.organizationId && workspace.organizationName)) {
        return <p className='p-3 text-xs text-ui-muted'>Workspace details unavailable.</p>
    }
    return <Capacity key={JSON.stringify([name, workspace.organizationId])} name={name} workspace={workspace} />
}

function Capacity({ name, workspace }: { name: string, workspace: ReturnType<typeof useWorkspace> }) {
    const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
    const [error, setError] = useState(false)
    const [version, setVersion] = useState(0)
    const { organizationId } = workspace
    useEffect(() => {
        const controller = new AbortController()
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)])
        const get = <T,>(path: string) => backendJsonRequest<T>(path, {
            cache: 'no-store', signal, errorMessage: 'Machine details unavailable.',
            headers: organizationId ? { 'x-organization-id': organizationId } : {},
        })
        const id = encodeURIComponent(name)
        Promise.allSettled([
            get<VM[]>('/vm/' + id), get<VMMetrics[]>('/vm/metrics/' + id),
            get<VmPublicServicesResponse>('/vm/' + id + '/public-services'),
        ]).then(([machine, samples, services]) => {
            if (controller.signal.aborted) return
            const vm = machine.status === 'fulfilled' && Array.isArray(machine.value)
                ? machine.value.find(row => row.name === name && (row.organization_id || '') === organizationId) : null
            if (!vm || vm.deleted_at || vm.instance_missing) return setError(true)
            const plan = samples.status === 'fulfilled' && Array.isArray(samples.value)
                ? capacityPlan(samples.value, name, Date.now()) : null
            const routes =
                services.status === 'fulfilled' && Array.isArray(services.value?.services) ? services.value.services.length : null
            const trend = samples.status === 'fulfilled' && Array.isArray(samples.value)
                ? forecast(samples.value, name, Date.now()) : null
            setSnapshot({ vm, plan, routes, trend })
        })
        return () => controller.abort()
    }, [name, organizationId, version])

    if (!snapshot && !error) return <p className='p-3 text-xs text-ui-muted' role='status'>Loading network and usage…</p>
    const plan = snapshot?.plan
    const trend = snapshot?.trend
    return <section aria-label={'Capacity for ' + name} className='grid gap-3 rounded-lg border border-ui-border p-3 text-sm'>
        <div className='flex flex-wrap items-center justify-between gap-2'>
            <h2 className='font-semibold'>Network and capacity</h2>
            <button type='button' className='text-xs text-ui-primary hover:underline' onClick={() => {
                setSnapshot(null)
                setError(false)
                setVersion(n => n + 1)
            }}>Reload readings</button>
        </div>
        {snapshot ? <>
            <p className='wrap-anywhere'>{networkAddress(snapshot.vm.device_eth0_ipv4_address)}
                {' · '}Public routes {snapshot.routes ?? 'unavailable'}</p>
            {plan ? <>
                <p className='text-xs text-ui-muted'>{plan.count} running samples · {new Date(plan.earliest).toLocaleString()}
                    {' – '}{new Date(plan.latest).toLocaleString()}</p>
                <p>Peaks · {plan.cpu.toFixed(2)} vCPU · {formatMegabytes(plan.memory)} memory · {formatMegabytes(plan.disk)} disk</p>
                <p>Suggested size · {plan.suggested.cpu} vCPU · {plan.suggested.memory} GiB memory · {plan.suggested.disk} GiB disk</p>
                <p className='text-xs text-ui-muted'>Includes 25% above observed peaks, rounded up with a floor of 1 vCPU,
                    2 GiB memory and 20 GiB disk. Check that the sample covers your busiest period.</p>
            </> : <p className='text-ui-muted'>No sizing estimate. Five complete running samples in the last 24 hours are needed.</p>}
            {trend ? <div>
                <p>Projected use in {trend.horizon.toFixed(1)} hours</p>
                <ul className='flex flex-wrap gap-4'>
                    {(['cpu', 'memory', 'disk'] as const).map(key => <li key={key}>
                        {key === 'cpu' ? 'CPU' : key === 'disk' ? 'Disk' : 'Memory'} · {trend[key] === null ? 'unavailable' :
                            trend[key] + '%' + (trend[key] >= 85 ? ' · review capacity' : '')}
                    </li>)}
                </ul>
                <p className='text-xs text-ui-muted'>Linear trend from median readings over {trend.hours.toFixed(1)} hours.
                    Short bursts and changes in demand can shift this estimate.</p>
            </div> : <p className='text-xs text-ui-muted'>Forecast needs 12 recent readings covering an hour at the same size.</p>}
            <a className='text-ui-primary hover:underline' href={'/vms/' + encodeURIComponent(name)}>
                Open VM for backups, disk and memory
            </a>
            {canProvision(snapshot.vm, workspace) && snapshot.vm.type === 'virtual-machine' &&
                <Autoscaling name={name} organizationId={organizationId} cpu={Number(snapshot.vm.limits_cpu)} />}
            {canProvision(snapshot.vm, workspace) && <ProvisionMachine
                organizationId={organizationId} workspace={workspace.organizationName || organizationId || 'your personal workspace'}
                suggested={plan?.suggested || { cpu: '2', memory: '4', disk: '20' }} />}
            {canProvision(snapshot.vm, workspace) && <ReplicaGuide />}
        </> : <p role='alert'>Machine details unavailable in this workspace.</p>}
    </section>
}
