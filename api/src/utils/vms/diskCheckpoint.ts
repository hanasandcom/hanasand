import type { LxdInstance } from './lxdDetails.ts'

// Enable only at a cold boot boundary. Changing virtual hardware underneath
// a saved image can make its CPU and device state impossible to restore.
export function checkpointPatch(vm: LxdInstance) {
    const config = vm.config || {}
    const memory = config['limits.memory']
    const root = vm.devices?.root
    if (vm.type !== 'virtual-machine' || vm.status !== 'Stopped' || vm.ephemeral || vm.stateful
        || config['migration.stateful'] || config['user.hanasand.delete_after'] || config['raw.qemu']
        || config['raw.qemu.conf'] || !/^[1-9][0-9]?GiB$/.test(memory || '') || !root || root.path !== '/'
        || !['data', 'default'].includes(root.pool) || root['size.state']) return
    const devices: NonNullable<LxdInstance['devices']> = { ...vm.devices, root: { ...root, 'size.state': memory } }
    for (const [name, device] of Object.entries(vm.expanded_devices || vm.devices || {})) {
        if (name === 'root' || device.type === 'nic') continue
        // LXD cannot checkpoint shared directories. Only detach our own
        // read-only installer cache once setup has completed successfully.
        if (name !== 'apt-cache' || !vm.devices?.[name] || device.type !== 'disk' || device.readonly !== 'true'
            || device.path !== '/mnt/hanasand-apt-cache' || device.source !== '/home/hanasand/.cache/hanasand-vm-apt') return
        try {
            if (JSON.parse(config['user.hanasand.provisioning_state'] || '{}').status !== 'Running') return
        } catch { return }
        delete devices[name]
    }
    return { devices, config: { 'migration.stateful': 'true', 'user.hanasand.disk_checkpoint': 'true' } }
}

export function canCheckpoint(vm: LxdInstance) {
    return vm.status === 'Running' && vm.type === 'virtual-machine' && !vm.ephemeral
        && vm.config?.['user.hanasand.disk_checkpoint'] === 'true' && vm.config['migration.stateful'] === 'true'
        && !vm.config['user.hanasand.delete_after'] && vm.config['user.hanasand.always_running'] !== 'true'
        && /^[1-9][0-9]?GiB$/.test(vm.config['limits.memory'] || '')
}
