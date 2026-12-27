import { expect, mock, test } from 'bun:test'

let starts = 0
let argon = false
let lastProbe = ''
let report: object[] = []
mock.module('#constants', () => ({ default: { vm_host_id: 'inspur' } }))
mock.module('#db', () => ({ default: async () => ({ rows: report }) }))
mock.module('#utils/vms/lxd.ts', () => ({
    getLocalLxdInstance: async () => ({ status: 'Stopped', config: { 'user.hanasand.desktop': argon ? 'argon' : undefined, 'volatile.uuid': 'a'.repeat(36) } }),
    startExistingVm: async () => { starts++ },
}))
mock.module('#utils/vms/nginxInstances.ts', () => ({ physicalName: async () => 'test' }))
mock.module('#utils/hostSshTransport.ts', () => ({
    targetFor: () => ({}), runSshCommand: async (_target: unknown, _command: string, script: string) => { lastProbe = script; return 'ready' },
}))

const { lookupExecutable, wakeForGuest } = await import('../../src/utils/vms/guestReadiness.ts')

test('stopped inventory can answer without booting and a live operation waits for startup', async () => {
    report = [{ power: 'stopped', present: true, inventory_at: '2026-01-01' }]
    expect(JSON.parse((await lookupExecutable('test', 'node'))!.output).foundInSystemPaths).toBe(true)
    expect(starts).toBe(0)
    report = []
    expect(await lookupExecutable('test', 'node')).toBeUndefined()
    expect(await wakeForGuest('test', 'bad;name')).toBe('Invalid executable name.')
    expect(starts).toBe(0)
    expect(await wakeForGuest('test')).toBeUndefined()
    expect(starts).toBe(1)
})

test('PureDarwin live commands start the guest and probe LXD exec', async () => {
    argon = true
    const before = starts
    lastProbe = ''
    expect(await wakeForGuest('test')).toBeUndefined()
    expect(starts).toBe(before + 1)
    expect(lastProbe).toContain('lxc exec --mode non-interactive test -- true')
})
