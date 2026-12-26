import { randomUUID } from 'node:crypto'
import { getLocalLxdInstance, lxdRequest, refreshLocalLxdDetails, waitForLxdOperation } from './lxd.ts'
import type { LxdInstance } from './lxdDetails.ts'
import { physicalName } from './nginxInstances.ts'
import { validateVmLoginName } from './vmLoginUserData.ts'

export function diskClonePlan(vm: LxdInstance, source: string, name: string) {
    const settings = vm.config || {}
    const devices = vm.expanded_devices || vm.devices || {}
    const root = devices.root
    if (vm.type !== 'virtual-machine' || vm.ephemeral || !['Running', 'Stopped'].includes(vm.status || '')
        || settings['user.hanasand.delete_after'] || settings['user.hanasand.transfer']
        || !root || root.type !== 'disk' || root.path !== '/' || !root.pool || root.source) {
        throw new Error('Choose a running or stopped VM with a complete, independent root disk.')
    }
    const login = settings['user.hanasand.disk_login'] || source
    validateVmLoginName(login)
    const config: Record<string, string> = {
        'boot.autostart': 'false',
        'user.hanasand.disk_login': login,
        // Never replay the source installer or its fixed network configuration on first boot.
        'cloud-init.user-data': '#cloud-config\nusers: []\n',
        'cloud-init.network-config': '',
        'cloud-init.vendor-data': '',
        'user.user-data': '',
        'user.vendor-data': '',
        'user.network-config': '',
    }
    for (const key of Object.keys(settings)) {
        if (key.startsWith('limits.') || key.startsWith('image.') || ['security.secureboot', 'security.csm',
            'user.hanasand.os', 'user.hanasand.sudo_password'].includes(key)) config[key] = settings[key]
        else if (key.startsWith('user.hanasand.') && key !== 'user.hanasand.disk_login') config[key] = ''
    }
    const overrides: Record<string, Record<string, string>> = { root: { ...root } }
    for (const [key, device] of Object.entries(devices)) {
        if (key === 'root') continue
        if (device.type === 'nic' && device.network) {
            overrides[key] = { type: 'nic', network: device.network, name: device.name || key }
        } else if (device.type === 'proxy' || (key === 'apt-cache' && device.type === 'disk' && device.readonly === 'true')) {
            overrides[key] = { type: 'none' }
        } else throw new Error('Detach extra disks and passthrough devices before duplicating this VM.')
    }
    return { name, type: 'virtual-machine', ephemeral: false, profiles: vm.profiles, config, devices: overrides }
}

export async function cloneDisk(source: string, name: string, authorize: () => Promise<void>) {
    await authorize()
    const vm = await getLocalLxdInstance(source)
    const plan = diskClonePlan(vm, source, name)
    const physical = await physicalName(source)
    const path = '/1.0/instances/' + encodeURIComponent(source) + '/snapshots'
    const snapshot = 'duplicate-' + randomUUID()
    const saved = await lxdRequest(path, {
        method: 'POST', body: { name: snapshot, stateful: false, expires_at: new Date(Date.now() + 86400000).toISOString() },
    })
    await waitForLxdOperation(saved.operation, 3600)
    try {
        await authorize()
        const operation = await lxdRequest('/1.0/instances', {
            method: 'POST', body: { ...plan, source: {
                type: 'copy', source: physical + '/' + snapshot, instance_only: true, live: false,
            } },
        })
        await waitForLxdOperation(operation.operation, 7200)
        const clone = await getLocalLxdInstance(name)
        if (clone.status !== 'Stopped' || !clone.config?.['volatile.uuid']
            || clone.config['volatile.uuid'] === vm.config?.['volatile.uuid']
            || clone.config['boot.autostart'] !== 'false') throw new Error('Could not verify independent disk copy.')
        const { reserveIpv4 } = await import('./persistentIpv4.ts')
        await reserveIpv4(clone)
        await refreshLocalLxdDetails(name)
    } finally {
        // Expiry is a fallback if the host is interrupted during snapshot cleanup.
        await lxdRequest(path + '/' + snapshot, { method: 'DELETE' })
            .then(result => waitForLxdOperation(result.operation, 3600))
            .catch(() => console.warn('Temporary VM copy snapshot awaiting expiry', snapshot))
    }
}
