import { createConnection } from 'node:net'
import config from '#constants'
import type { LxdInstance } from './lxdDetails.ts'
import { physicalName } from './nginxInstances.ts'

export async function demandPage(action: 'prepare' | 'start', vm: LxdInstance) {
    const uuid = vm.config?.['volatile.uuid']
    if (config.vm_host_id !== 'inspur' || config.lxd_project || !vm.stateful || !uuid
        || vm.config?.['user.hanasand.disk_checkpoint'] !== 'true' || vm.config?.['user.hanasand.delete_after']) return false
    const name = await physicalName(vm.name)
    const managed = Boolean(vm.config?.['raw.qemu']?.includes('/hn-resume.sock'))
    return new Promise<boolean>((resolve, reject) => {
        const socket = createConnection('/var/snap/lxd/common/lxd/hn-demand.sock')
        let reply = ''
        let sent = false
        socket.setTimeout(100_000, () => socket.destroy(new Error('VM checkpoint worker timed out.')))
        socket.once('connect', () => {
            sent = true
            socket.write(JSON.stringify({ action, name, uuid }) + '\n')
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
            if (reply.trim() === (action === 'start' ? 'running' : 'prepared')) return resolve(true)
            reject(new Error('VM checkpoint verification failed. The saved state was preserved.'))
        })
    })
}
