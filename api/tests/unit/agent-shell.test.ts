import { test, expect } from 'bun:test'
import { spawn } from 'node:child_process'
import { persistentShell, sessionCommand } from '../../src/utils/vms/agentShell.ts'

test('shell retains cwd, quoted variables and background output after failures and retries', async () => {
    const shell = persistentShell(spawn('sh', ['-s']), () => {})
    try {
        expect((await shell.run('cd /tmp && x=\'hello world\'; false')).exitCode).toBe(1)
        expect((await shell.run('printf "%s:%s" "$PWD" "$x"')).output).toBe('/tmp:hello world')
        expect((await shell.run('printf "%09000d" 0')).truncated).toBe(true)
        await shell.run('(sleep 0.05; echo ready) &')
        expect((await shell.run('wait; cat')).output).toContain('ready')
        expect((await shell.run('echo ok')).output).toBe('ok\n')
        expect((await shell.run('echo ok')).output).toBe('ok\n')
    } finally { shell.close() }
})
test('missing shell never silently restarts on another machine', async () => {
    expect(await sessionCommand(crypto.randomUUID(), false, 'fixture', 'ovh', undefined, 'echo fixture')).toEqual({ closed: true })
})
