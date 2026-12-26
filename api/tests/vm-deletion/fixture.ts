import { beforeEach, mock } from 'bun:test'
import Fastify from 'fastify'

export const day = 86400000
export const state = {
    now: 0,
    vm: null as any,
    instance: null as any,
    failAt: '',
    removed: 0,
    starts: 0,
    operationId: '',
    waitResult: null as any,
    waitCalls: [] as Array<[string | undefined, number]>,
    pendingPatch: null as any,
    sentEmails: [] as Array<{ to: string, subject: string }>,
    waitGate: undefined as Promise<void> | undefined,
    onWaitStarted: undefined as (() => void) | undefined,
}

let tail = Promise.resolve()
const clone = (value: any) => structuredClone(value)

mock.module('../../src/constants.ts', () => ({ default: { vm_host_id: 'inspur' } }))
mock.module('../../src/utils/db.ts', () => ({
    withDatabaseAdvisoryLock: async (_key: string, work: () => Promise<unknown>) => {
        const prior = tail
        let release!: () => void
        tail = new Promise(resolve => { release = resolve })
        await prior
        try { return await work() } finally { release() }
    },
    default: async (sql: string, params: any[] = []) => {
        if (sql.startsWith('WITH removed AS')) {
            const vm = state.vm
            if (!vm?.deleted_at || !vm.deletion_restore?.instanceMissing) return { rows: [] }
            state.vm = null
            return { rows: [{ name: vm.name }] }
        }
        if (sql.startsWith('SELECT *')) return { rows: state.vm ? [clone(state.vm)] : [] }
        if (sql.includes('WHERE v.owner = \'anonymous\'')) return { rows: state.vm?.owner === 'anonymous' && !state.vm.deleted_at ? [{ name: state.vm.name, powered_off_at: state.vm.powered_off_at ?? null, stopped_at: state.vm.powered_off_at ?? null, retention_due: Boolean(state.instance?.status === 'Stopped' && state.vm.powered_off_at && Date.parse(state.vm.powered_off_at) <= state.now - day) }] : [] }
        if (sql.startsWith('SELECT name')) {
            const eligible = state.vm && (sql.includes('delete_after <=') ? Date.parse(state.vm.delete_after) <= state.now : sql.includes('delete_after >') ? Date.parse(state.vm.delete_after) > state.now : state.vm.deleted_at)
            return { rows: eligible ? [{ name: state.vm.name }] : [] }
        }
        if (sql.includes('SET deleted_at = NOW()')) {
            if (!sql.includes('INTERVAL \'14 days\'')) throw new Error(`Unexpected VM retention period: ${sql}`)
            Object.assign(state.vm, { deleted_at: new Date(state.now).toISOString(), delete_after: new Date(state.now + 14 * day).toISOString(), deletion_restore: JSON.parse(params[1]), deletion_error: params[2] ?? null })
        }
        else if (sql.includes('SET deleted_at = $2')) {
            Object.assign(state.vm, { deleted_at: params[1], delete_after: params[2], deletion_restore: JSON.parse(params[3]), deletion_error: null })
            return { rows: [clone(state.vm)] }
        }
        else if (sql.includes('SET powered_off_at = COALESCE')) state.vm.powered_off_at ||= params[1]
        else if (sql.includes('SET powered_off_at = NULL')) state.vm.powered_off_at = null
        else if (sql.includes('SET deleted_at = NULL')) {
            if (state.failAt === 'restore-db') throw new Error('Database write failed')
            Object.assign(state.vm, { deleted_at: null, delete_after: null, deletion_restore: null, deletion_error: null })
        } else if (sql.startsWith('UPDATE vms SET deletion_error')) state.vm.deletion_error = params[1] ?? null
        else if (sql.startsWith('DELETE FROM vms') && sql.includes('owner = $2')) state.vm = null
        else if (!sql.startsWith('DELETE FROM vm_shutdown')) throw new Error(`Unexpected SQL: ${sql}`)
        return { rows: state.vm ? [clone(state.vm)] : [] }
    },
}))
mock.module('../../src/utils/vms/lxd.ts', () => ({
    getLocalLxdInstance: async () => { if (!state.instance) throw new Error('Missing instance'); return clone(state.instance) },
    setLocalLxdInstanceState: async (_name: string, action: string) => {
        if (state.failAt === action) throw new Error(`Failed to ${action}`)
        if (action === 'start') state.starts++
        if (action === 'stop' && state.instance.ephemeral) throw new Error('Would destroy ephemeral disk')
        state.instance.status = action === 'start' ? 'Running' : 'Stopped'
    },
    lxdRequest: async (path: string, options: any = {}) => {
        if (path.includes('?recursion')) {
            if (state.failAt === 'host') throw new Error('Host unavailable')
            return { metadata: state.instance ? [{ name: state.instance.name }] : [] }
        }
        if (options.method === 'PATCH') {
            if (!state.operationId) {
                Object.assign(state.instance, options.body)
                return {}
            }
            state.pendingPatch = options.body
            return { operation: state.operationId }
        }
        if (options.method === 'DELETE') {
            if (state.failAt === 'purge') throw new Error('Disk delete failed')
            state.removed++; state.instance = null
            return {}
        }
        throw new Error(`Unexpected LXD request: ${path}`)
    },
    waitForLxdOperation: async (operation: string | undefined, timeout: number) => {
        state.waitCalls.push([operation, timeout])
        state.onWaitStarted?.()
        if (state.waitGate) await state.waitGate
        const result = clone(state.waitResult)
        if (result.metadata.status_code === 200 && state.pendingPatch) Object.assign(state.instance, state.pendingPatch)
        state.pendingPatch = null
        return result
    },
}))
mock.module('../../src/utils/vms/access.ts', () => ({ vmViewer: async (req: any, res: any) => {
    if (!req.headers.id) { res.status(401).send({ error: 'Unauthorized' }); return null }
    return { id: req.headers.id, admin: req.headers.id === 'admin' }
} }))
mock.module('../../src/utils/systemEvent.ts', () => ({ recordSystemEvent: async () => {} }))
mock.module('../../src/utils/auth/sessionNetwork.ts', () => ({ sessionNetwork: async () => ({ ip: '203.0.113.4', network: { city: 'Oslo', region: 'Oslo', country: 'Norway' }, private_ip: null }) }))
mock.module('../../src/utils/mail/system.ts', () => ({ sendSystemMail: async (message: { to: string, subject: string }) => { state.sentEmails.push({ to: message.to, subject: message.subject }) } }))
mock.module('../../src/utils/vms/deletionMail.ts', () => ({
    vmDeletionNotificationRecipients: async () => [{ email: 'owner@example.test' }, { email: 'admin@example.test' }],
    vmDeletionScheduledMail: ({ vmName }: { vmName: string }) => ({ subject: `VM ${vmName} scheduled`, textBody: '', htmlBody: '' }),
}))
const { scheduleVmDeletion, restoreVm, maintainDeletedVms, deletionMarker } = await import('../../src/utils/vms/deletion.ts')
const { default: deleteVM, restoreVM } = await import('../../src/handlers/vms/delete.ts')
export const operations = { scheduleVmDeletion, restoreVm, maintainDeletedVms, deletionMarker }
export const app = Fastify()
app.delete('/vm/:id', deleteVM)
app.post('/vm/:id/restore', restoreVM)

beforeEach(() => {
    state.now = Date.parse('2026-09-12T12:00:00Z'); state.removed = 0; state.starts = 0; state.failAt = ''
    state.operationId = ''; state.waitResult = { metadata: { status_code: 200 } }; state.waitCalls = []; state.pendingPatch = null
    state.waitGate = undefined; state.onWaitStarted = undefined
    state.sentEmails = []
    state.vm = { name: 'cashflow', owner: 'owner', organization_id: 'org-1', primary_host: 'inspur', deleted_at: null, delete_after: null, deletion_restore: null, deletion_error: null }
    state.instance = { name: 'cashflow', status: 'Running', ephemeral: true, config: { 'boot.autostart': 'true', 'limits.cpu': '2' } }
})
