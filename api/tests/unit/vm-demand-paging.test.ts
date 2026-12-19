import { afterAll, expect, mock, test } from 'bun:test'
import { EventEmitter } from 'node:events'

let reply = 'prepared'
const calls: object[] = []
mock.module('../../src/constants.ts', () => ({ default: { vm_host_id: 'inspur' } }))
mock.module('../../src/utils/vms/nginxInstances.ts', () => ({ physicalName: async () => 'physical-vm' }))
mock.module('node:net', () => ({
    createConnection: () => {
        const socket = Object.assign(new EventEmitter(), {
            setTimeout() {},
            write(body: string) {
                calls.push(JSON.parse(body))
                socket.emit('data', Buffer.from(reply + '\n'))
                socket.emit('end')
            },
        })
        queueMicrotask(() => socket.emit('connect'))
        return socket
    },
}))
afterAll(() => mock.restore())
const { demandPage } = await import('../../src/utils/vms/demandPaging.ts')
const config = { 'volatile.uuid': 'instance-uuid', 'user.hanasand.disk_checkpoint': 'true' }
const vm = { name: 'public-vm', config, stateful: true }

test('never sends deleted, cold or unowned checkpoints to the worker', async () => {
    expect(await demandPage('start', { ...vm, stateful: false })).toBe(false)
    expect(await demandPage('start', { ...vm, config: {} })).toBe(false)
    expect(await demandPage('start', { ...vm, config: { ...config, 'user.hanasand.delete_after': 'soon' } })).toBe(false)
    expect(calls).toHaveLength(0)
})

test('uses the exact physical instance and verifies the worker outcome', async () => {
    expect(await demandPage('prepare', vm)).toBe(true)
    expect(calls[0]).toEqual({ name: 'physical-vm', action: 'prepare', uuid: 'instance-uuid' })
    reply = 'running'
    expect(await demandPage('start', vm)).toBe(true)
    reply = 'fallback'
    expect(await demandPage('start', vm)).toBe(false)
    reply = 'error'
    await expect(demandPage('start', vm)).rejects.toThrow('verification failed')
})
