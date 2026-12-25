import { afterEach, expect, mock, test } from 'bun:test'
import { widgetGuest, widgetProbe } from '../../src/utils/vms/widgetProbe.ts'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

let allowed = true
let authorized = true
let rows = [{ name: 'demo', primary_host: 'inspur', created: 'now', owner: 'alice' }]
const query = mock(async (sql: string, args: unknown[]) => ({ rows, sql, args }))
const ssh = mock(async (host: string, cmd: string, script: string): Promise<string> => { throw new Error([host, cmd, script].join(' ')) })
mock.module('#db', () => ({ default: query }))
mock.module('#utils/hostSshTransport.ts', () => ({ runSshCommand: ssh, targetFor: (host: string) => host }))
mock.module('#utils/contentOrganization.ts', () => ({
    contentOrganizationAccess: async () => allowed,
    requestedContentOrganization: () => 'current',
}))
mock.module('#utils/vms/access.ts', () => ({ vmViewer: async () => authorized ? { id: 'alice', admin: false } : null }))
const { default: getDiagnostics } = await import('../../src/handlers/vms/widgetDiagnostics.ts')
const { widgetDiagnostics, summarize } = await import('../../src/utils/vms/widgetDiagnostics.ts')
const reply = {
    header: mock(() => reply),
    status: mock(() => reply),
    send: mock((body: unknown) => body),
}
const get = () => getDiagnostics({ query: { user: 'bob', vm: 'other' } } as never, reply as never)
const originalHost = process.env.VM_HOST_ID
const originalProject = process.env.LXD_PROJECT

afterEach(() => {
    if (originalHost == null) delete process.env.VM_HOST_ID
    else process.env.VM_HOST_ID = originalHost
    if (originalProject == null) delete process.env.LXD_PROJECT
    else process.env.LXD_PROJECT = originalProject
    allowed = authorized = true
    ssh.mockClear()
    query.mockClear()
})

test('authenticates before lookup and never probes in isolated staging', async () => {
    authorized = false
    await get()
    authorized = true
    allowed = false
    await get()
    expect(reply.status).toHaveBeenCalledWith(403)
    allowed = true
    process.env.VM_HOST_ID = 'staging-disabled'
    await get()
    expect(reply.status).toHaveBeenCalledWith(503)
    expect(query).not.toHaveBeenCalled()
    expect(ssh).not.toHaveBeenCalled()
})

test('rechecks active workspace, identity and manage permission before cache hits', async () => {
    process.env.VM_HOST_ID = 'inspur'
    delete process.env.LXD_PROJECT
    ssh.mockResolvedValue('[["sample 0 0 3 0 0 0"]]')
    const responses = await Promise.all([get(), get()])
    expect(responses[0]).toMatchObject({ worst: 'demo', partial: false, machines: [{ name: 'demo', severity: 'critical', lines: ['3 × HTTP 502'] }] })
    expect(query).toHaveBeenCalledTimes(2)
    expect(ssh).toHaveBeenCalledTimes(1)
    expect(reply.header).toHaveBeenCalledWith('Cache-Control', 'private, no-store')
    const [sql, args] = query.mock.calls[0]
    expect(args).toEqual(['current', 'alice', false])
    for (const clause of ['organization_id IS NOT DISTINCT FROM', 'deleted_at IS NULL', 'delete_after IS NULL', 'vm_user_has_access', 'vm_user_can_manage']) expect(sql).toContain(clause)
    rows = [{ ...rows[0], created: 'recreated' }]
    ssh.mockResolvedValue('["stopped"]')
    expect(await get()).toMatchObject({ worst: null, machines: [{ severity: 'stopped' }] })
    expect(ssh).toHaveBeenCalledTimes(2)
    rows = []
    expect(await get()).toMatchObject({ worst: null, machines: [] })
})

test('ranks only real problems, keeps partial coverage explicit and limits each summary to three lines', async () => {
    const inventory = ['quiet', 'offline', 'small', 'bad', 'missing'].map(name => ({ name, primary_host: 'ovhcloud', owner: 'bob', created: 'now' }))
    ssh.mockResolvedValue(JSON.stringify([
        ['sample 0 0 0 0 0 0'], 'stopped', ['sample 0 0 0 0 1 0'], ['sample 1 1 5 2 1 0', 'partial'], null,
    ]))
    const report = await widgetDiagnostics(inventory, null)
    expect(report?.worst).toBe('bad')
    expect(report?.partial).toBeTrue()
    expect(report?.machines[0].lines).toEqual(['1 × Memory or disk exhausted', '5 × HTTP 502', '1 × Service failure'])
    expect(report?.machines[1].severity).toBe('warning')
    expect(ssh.mock.calls[0][0]).toBe('ovh')
    expect(ssh).toHaveBeenCalledTimes(1)
    ssh.mockRejectedValueOnce(new Error('private host error'))
    const failed = await widgetDiagnostics(inventory, 'another')
    expect(failed).toMatchObject({ partial: true, worst: null })
    expect(JSON.stringify(failed)).not.toContain('private host error')
})

test('rejects impossible or malformed guest output and invalid targets', () => {
    for (const row of [['sample 1 1 0 0 0 199'], ['SECRET=example'], ['partial'], null, [], [['sample 0 0 0 0 0 0']]]) {
        expect(summarize('alpha', row)).toMatchObject({ severity: 'unknown', lines: ['Logs unavailable'] })
    }
    expect(() => widgetProbe(['--other'])).toThrow()
    expect(() => widgetProbe(['name; echo'])).toThrow()
    expect(() => widgetProbe(Array(513).fill('alpha'))).toThrow()
})

test('runs the fixed host and guest scripts against isolated fake CLI tools without exposing raw logs', () => {
    const dir = mkdtempSync(join(tmpdir(), 'widget-probe-'))
    const script = (name: string, body: string) => writeFileSync(join(dir, name), '#!/bin/sh\n' + body, { mode: 0o700 })
    try {
        script('lxc', `
if [ "$1" = list ]; then
    echo '[{"name":"warmv-abc123","status":"Running","config":{"user.hanasand.nginx_pool":"assigned","user.hanasand.claimed_name":"Alpha"}},{"name":"other","status":"Stopped"}]'
elif [ "$4" = warmv-abc123 ]; then
    exec sh -s
else exit 1; fi`)
        script('timeout', 'shift 3; exec "$@"')
        script('journalctl', 'exit 0')
        const now = new Date().toISOString().slice(0, 19)
        script('docker', `
if [ "$1" = ps ]; then echo abcdef; else
    echo 'HTTP/1.1" 502 private-password'
    echo '{"statusCode":503,"token":"SECRET"}'
    echo 'successful request took 502 milliseconds'
    echo '${now}Z HTTP/1.1" 200 SECRET'
    echo '${now}Z connection refused'
    echo '${now}Z no space left on device'
fi`)
        const scriptText = widgetProbe(['alpha', 'other', 'missing'])
        expect(widgetGuest).not.toContain('git ')
        const result = Bun.spawnSync(['python3', '-'], { stdin: Buffer.from(scriptText), env: { PATH: dir + ':/usr/bin:/bin' } })
        expect(result.exitCode).toBe(0)
        const output = JSON.parse(result.stdout.toString())
        expect(output[0]).toContain('sample 1 0 1 1 1 0')
        expect(summarize('alpha', output[0]).lines).toEqual([
            now.slice(11, 16) + 'Z · Docker · Memory or disk exhausted',
            now.slice(11, 16) + 'Z · Docker · Connection failure',
            now.slice(11, 16) + 'Z · Docker · HTTP 2xx',
        ])
        expect(output[1]).toBe('stopped')
        expect(output[2]).toBeNull()
        expect(result.stdout.toString()).not.toMatch(/SECRET|private-password/)
    } finally {
        rmSync(dir, { recursive: true, force: true })
    }
})

test('routine system log events are timestamped without raising an incident', () => {
    const stamp = new Date().toISOString().slice(0, 19)
    expect(summarize('demo', ['event System ' + stamp + ' 7']).severity).toBe('unknown')
    expect(summarize('demo', ['sample 0 1 0 0 0 0', 'event System ' + stamp + ' 7']).lines).toEqual(['1 × Service failure'])
    const report = summarize('demo', ['sample 0 0 0 0 0 0', 'event System ' + stamp + ' 7'])
    expect(report).toMatchObject({ severity: 'ok', score: 0, lines: [stamp.slice(11, 16) + 'Z · System · Service started'] })
})
