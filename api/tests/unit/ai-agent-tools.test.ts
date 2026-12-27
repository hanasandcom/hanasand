import { afterAll, beforeEach, expect, mock, test } from 'bun:test'
import Fastify from 'fastify'
import { spawn } from 'node:child_process'
import type { AgentTargetVmRow } from '../../src/utils/vms/agentTargetQuery.ts'

const vm: AgentTargetVmRow = {
    name: 'member-vm', owner: 'owner', created_by: 'owner', organization_id: null, access_users: ['viewer'],
    status: 'RUNNING', type: 'virtual-machine', architecture: 'x86_64', created: '2026-01-01', last_used: '',
    config_image_description: 'Ubuntu', limits_cpu: '2', limits_memory: '2GiB',
    device_eth0_ipv4_address: '192.0.2.10', last_checked: '',
}
let workloadResult = '0'
const sshCalls: Array<{ target: unknown, command: string }> = []
const activeActors = new Set(['viewer', 'editor'])

mock.module('#constants', () => ({ default: {} }))
class MailAccessDenied extends Error {}
mock.module('#utils/mail/shared.ts', () => ({ MailAccessDenied }))
mock.module('#utils/mail/accounts.ts', () => ({
    getMailAccess: async (actor: string, target = actor) => {
        if (target !== actor && target !== 'shared:support') throw new MailAccessDenied()
        return { targetUser: target, username: target, password: 'fixture' }
    },
}))
mock.module('#utils/mail/jmap.ts', () => ({
    getMailboxList: async () => ({ mailboxes: [{ id: 'inbox', name: 'Inbox' }] }),
    getMessageWithSession: mock(),
    searchMessagePageWithSession: async (username: string) => ({
        messages: [{ id: username + '-match', subject: 'Fixture', from: [], preview: '', receivedAt: '' }],
    }),
}))
mock.module('#utils/auth/tokenWrapper.ts', () => ({ default: async () => ({ valid: true, id: 'editor' }) }))
mock.module('#utils/systemEvent.ts', () => ({ recordSystemEvent: async () => {} }))
mock.module('#utils/hostSsh.ts', () => ({ hostConsoleNames: ['inspur', 'ovh'], inspectHost: async () => ({ status: 'online' }) }))
mock.module('#db', () => ({
    withTransaction: async () => { throw new Error('Unexpected transaction') },
    withDatabaseAdvisoryLock: async (_name: string, callback: () => Promise<unknown>) => callback(),
    identityQueryOnce: async () => ({ rows: [] }),
    default: async (sql: string, params?: unknown[]) => {
        if (sql.includes('AND vm_user_can_manage(name,$2)') && params?.[1] !== 'viewer') return { rows: [] }
        if (sql.includes('display_name') && params?.[0] === 'sample') {
            return { rows: [{ name: 'sample', primary_host: 'inspur', manage: params[1] === 'viewer' }] }
        }
        if (sql.includes('SELECT id FROM users')) {
            return { rows: activeActors.has(String(params?.[0])) ? [{ id: params?.[0] }] : [] }
        }
        if (sql.includes('vm_user_has_access(v.name, $1)')) {
            return { rows: String(params?.[0]) === 'viewer' ? [vm] : [] }
        }
        return { rows: [] }
    },
}))
mock.module('#utils/auth/internalToken.ts', () => ({
    default: (req: any) => req.headers.authorization === 'Bearer internal-test-key',
}))
mock.module('#utils/auth/organizationPageAccess.ts', () => ({
    default: async () => false,
    hasHanasandInternalRouteAccess: async () => ({ valid: true }),
    hasHanasandInternalPageAccess: async (actorId: string) => actorId === 'editor',
}))
mock.module('#utils/recovery.ts', () => ({ recoveryReadOnly: () => false }))
mock.module('#utils/vms/status.ts', () => ({ invalidateLiveVmStatus: () => {}, withLiveVmStatuses: async (rows: AgentTargetVmRow[]) => rows }))
mock.module('#utils/hostSshTransport.ts', () => ({
    openMachineStream: async () => spawn('sh', ['-s']),
    hostConsoleNames: ['inspur', 'ovh'],
    hostLabels: { inspur: 'Inspur', ovh: 'OVH' },
    inspectHost: async (id: string) => ({
        id, name: id === 'inspur' ? 'Inspur' : 'OVH', status: 'online',
        hostname: 'worker', operatingSystem: 'Linux', address: 'hidden', username: 'hidden',
    }),
    targetFor: (name: string) => ({ name }),
    runSshCommand: async (target: unknown, command: string) => {
        sshCalls.push({ target, command })
        if (command.includes('python3')) return JSON.stringify({ exitCode: 0, output: 'token=example abc' })
        if (command.includes('list-units')) return workloadResult
        return 'release deployed'
    },
}))

const { default: handleAiAgentTools, buildAgentHostTaskCommand } = await import('../../src/handlers/aiAgentTools.ts')
const app = Fastify()
app.post('/internal/ai-agent-tools', handleAiAgentTools)

beforeEach(() => { sshCalls.length = 0; workloadResult = '0' })
afterAll(() => app.close())

function request(body: Record<string, unknown>, authorization = 'Bearer internal-test-key') {
    return app.inject({
        method: 'POST',
        url: '/internal/ai-agent-tools',
        headers: { authorization },
        payload: body,
    })
}

test('internal AI bridge requires its service credential and an active actor', async () => {
    const missing = await request({ actorId: 'editor', action: 'list_hosts' }, '')
    expect(missing.statusCode).toBe(403)

    const inactive = await request({ actorId: 'deleted', action: 'list_vms' })
    expect(inactive.statusCode).toBe(404)
})

test('VM inventory only returns targets accessible to the signed actor', async () => {
    const response = await request({ actorId: 'viewer', action: 'list_vms' })
    expect(response.statusCode).toBe(200)
    expect(response.json().vms.map((target: { id: string }) => target.id)).toEqual(['member-vm'])
    expect(JSON.stringify(response.json())).not.toContain('accessUsers')
    expect(JSON.stringify(response.json())).not.toContain('Internal VM control')
})

test('host inventory requires owner/editor access and strips connection details', async () => {
    const denied = await request({ actorId: 'viewer', action: 'list_hosts' })
    expect(denied.statusCode).toBe(403)

    const allowed = await request({ actorId: 'editor', action: 'list_hosts' })
    expect(allowed.statusCode).toBe(200)
    expect(allowed.json().hosts[0]).toEqual({
        id: 'inspur', name: 'Inspur', status: 'online', hostname: 'worker', operatingSystem: 'Linux',
    })
    expect(JSON.stringify(allowed.json())).not.toContain('hidden')
})

test('production deploy is a fixed Inspur task and always preserves the port 3000 upstream', async () => {
    const command = buildAgentHostTaskCommand('redeploy_hanasand_production')
    expect(command).toContain('git branch --show-current')
    expect(command).toContain('= main')
    expect(command).toContain('docker compose --project-name hanasand up --build -d frontend api')
    expect(command).toContain('/home/hanasand/ops/scripts/hanasand/frontend-upstream.py')
    expect((command.match(/= 3000/g) || [])).toHaveLength(2)
    expect(command).toContain('frontend)" = 3000')
    expect(command).not.toContain('candidate')
    expect(buildAgentHostTaskCommand('run arbitrary shell')).toBeNull()

    const response = await request({
        actorId: 'editor', action: 'run_host_task', host: 'inspur',
        task: 'redeploy_hanasand_production',
    })
    expect(response.statusCode).toBe(200)
    expect(response.headers['content-type']).toContain('application/x-ndjson')
    expect(response.body).toContain('"type":"complete"')
    expect(sshCalls).toHaveLength(1)
    expect(sshCalls[0].command).toBe(command)
})

test('an idle host executes the exact requested action once for an authorized actor', async () => {
    const body = { action: 'power_host', host: 'ovh', hostAction: 'reboot' }
    expect((await request({ ...body, actorId: 'viewer' })).statusCode).toBe(403)
    expect(sshCalls).toHaveLength(0)
    const response = await request({ ...body, actorId: 'editor' })
    expect(response.statusCode).toBe(202)
    expect(response.json().status).toBe('requested')
    expect(sshCalls.map(call => call.command).slice(1)).toEqual(['sudo -n systemctl --no-block reboot'])
})

test('active workloads require confirmation and unknown activity blocks dispatch', async () => {
    const body = { actorId: 'editor', action: 'power_host', host: 'inspur', hostAction: 'poweroff' }
    workloadResult = '2'
    expect((await request(body)).json().preview.runningServiceCount).toBe(2)
    workloadResult = 'unknown'
    expect((await request(body)).statusCode).toBe(503)
    expect(sshCalls.every(call => call.command.includes('list-units'))).toBe(true)
})

test('mail searches use only the actor or the selected authorized shared mailbox', async () => {
    const body = { actorId: 'viewer', action: 'search_mail', query: 'fixture' }
    for (const mailboxUser of [undefined, 'shared:support']) {
        const response = await request({ ...body, mailboxUser })
        expect(response.statusCode).toBe(200)
        expect(response.json().searchedAccounts).toBe(1)
        expect(response.json().results.map((item: { mailboxUser: string }) => item.mailboxUser)).toEqual([mailboxUser || 'viewer'])
    }
    for (const action of ['search_mail', 'read_mail']) {
        const response = await request({ ...body, action, mailboxUser: 'editor', messageId: 'message', mailboxId: 'inbox' })
        expect(response.statusCode).toBe(403)
    }
})

test('real commands require an active account and current permission on exactly one target', async () => {
    const payload = { action: 'run_command', actorId: 'viewer', host: 'inspur', command: 'uname -m' }
    expect((await request(payload, 'Bearer wrong')).statusCode).toBe(403)
    expect((await request({ ...payload, actorId: 'disabled' })).statusCode).toBe(404)
    expect((await request(payload)).statusCode).toBe(403)
    expect((await request({ ...payload, vmName: 'sample' })).statusCode).toBe(400)
    expect((await request({ ...payload, host: undefined, vmName: 'other' })).statusCode).toBe(403)
    expect((await request({ ...payload, actorId: 'editor', host: 'unknown' })).statusCode).toBe(403)
    expect(sshCalls).toHaveLength(0)
    expect((await request({ ...payload, actorId: 'editor' })).json().output).toBe('token=[redacted] abc')
    expect((await request({ ...payload, host: undefined, vmName: 'sample' })).statusCode).toBe(200)
    expect(sshCalls).toHaveLength(2)
    expect(sshCalls[0].command).not.toContain('uname')
})

test('project stages require management even with host inventory rights', async () => {
    const before = sshCalls.length
    for (const action of ['project_target', 'project_test', 'project_deploy']) {
        expect((await request({ actorId: 'editor', action, vmName: 'sample' })).statusCode).toBe(403)
    }
    expect((await request({ actorId: 'viewer', action: 'project_target', vmName: 'sample' })).json().ok).toBe(true)
    expect(sshCalls.length).toBe(before)
})

test('shell continuation requires the same actor, target and fresh permissions on every step', async () => {
    const sessionId = crypto.randomUUID()
    const payload = { action: 'run_command', actorId: 'viewer', vmName: 'sample', command: 'echo "$value"', sessionId }
    expect((await request({ ...payload, startSession: true, command: 'value=ok' })).json().ok).toBe(true)
    expect((await request({ ...payload, actorId: 'editor' })).statusCode).toBe(409)
    expect((await request({ ...payload, vmName: 'other' })).statusCode).toBe(403)
    expect((await request({ ...payload, actorId: 'deleted' })).statusCode).toBe(404)
    expect((await request(payload)).json().output.trim()).toBe('ok')
    await request({ ...payload, command: 'exit' })
    expect((await request(payload)).statusCode).toBe(409)
})

test('authenticated polls collect the same command once and reject substitutions and replays', async () => {
    const sessionId = crypto.randomUUID()
    const commandId = crypto.randomUUID()
    const payload = { action: 'run_command', actorId: 'viewer', vmName: 'sample', sessionId, commandId,
        command: 'n=$((n+1)); sleep 13; echo "$n"', startSession: false, poll: true }
    expect((await request({ ...payload, sessionId: undefined })).statusCode).toBe(400)
    expect((await request({ ...payload, startSession: true, poll: false })).json()).toEqual({ pending: true })
    expect((await request({ ...payload, actorId: 'editor' })).statusCode).toBe(409)
    expect((await request({ ...payload, actorId: 'disabled' })).statusCode).toBe(404)
    expect((await request({ ...payload, vmName: 'other' })).statusCode).toBe(403)
    expect((await request({ ...payload, command: 'date' })).statusCode).toBe(409)
    expect((await request({ ...payload, commandId: crypto.randomUUID() })).statusCode).toBe(409)
    expect((await request({ ...payload, poll: false })).statusCode).toBe(409)
    expect((await request(payload)).json().output.trim()).toBe('1')
    expect((await request(payload)).json().output.trim()).toBe('1')
    expect((await request({ ...payload, poll: false })).statusCode).toBe(409)
    await request({ ...payload, commandId: crypto.randomUUID(), poll: false, command: 'exit' })
}, 20000)
