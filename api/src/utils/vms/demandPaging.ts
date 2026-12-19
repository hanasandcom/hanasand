import { createConnection } from 'node:net'
import config from '#constants'
import type { LxdInstance } from './lxdDetails.ts'
import { physicalName } from './nginxInstances.ts'

export async function demandPage(action: 'prepare' | 'start' | 'cold' | 'save', vm: LxdInstance) {
    const uuid = vm.config?.['volatile.uuid']
    if (config.vm_host_id !== 'inspur' || config.lxd_project || !uuid
        || Boolean(vm.stateful) !== (action === 'start' || action === 'prepare')
        || vm.config?.['user.hanasand.disk_checkpoint'] !== 'true' || vm.config?.['user.hanasand.delete_after']) return false
    if (action === 'save' && !vm.config?.['raw.qemu.conf']?.includes('share = "on"')) return false
    const name = await physicalName(vm.name)
    const managed = Boolean(vm.config?.['raw.qemu']?.includes('/hn-resume.sock'))
    const expected = { start: 'running', prepare: 'prepared', cold: 'configured', save: 'saved' }
    return new Promise<boolean>((resolve, reject) => {
        const socket = createConnection('/var/snap/lxd/common/lxd/hn-demand.sock')
        let reply = ''
        let sent = false
        socket.setTimeout(100_000, () => socket.destroy(new Error('VM checkpoint worker timed out.')))
        socket.once('connect', () => {
            sent = true
            socket.write(JSON.stringify({ action, name, uuid, mapped: true }) + '\n')
        })
        socket.on('data', chunk => {
            reply += chunk.toString()
            if (reply.length > 64) socket.destroy(new Error('Invalid checkpoint worker reply.'))
        })
        socket.once('error', error => {
            if (!sent && !managed) resolve(false)
            else reject(error)
        })
        socket.once('end', () => {
            if (reply.trim() === 'fallback') return resolve(false)
            if (reply.trim() === expected[action]) return resolve(true)
            reject(new Error('VM checkpoint verification failed. Check the VM state before retrying.'))
        })
    })
}
