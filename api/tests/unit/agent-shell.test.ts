import { test, expect } from 'bun:test'
import { sessionLauncher } from '../../src/utils/vms/machineScript.ts'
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

test('supervisor forwards commands, strips lease markers and ends background processes on disconnect', async () => {
    const child = spawn('sh', ['-c', sessionLauncher()])
    const shell = persistentShell(child, () => {})
    try {
        const result = shell.run('sleep 0.1; sleep 30 & echo "$!"')
        shell.touch()
        const pid = Number((await result).output.trim())
        expect(pid).toBeGreaterThan(1)
        expect((await shell.run('echo good')).output.trim()).toBe('good')
        const done = new Promise(resolve => child.once('close', resolve))
        child.stdin.end()
        await done
        expect(() => process.kill(pid, 0)).toThrow()
    } finally { shell.close() }
})

test('live snapshots exclude partial lines and shell framing', async () => {
    const shell = persistentShell(spawn('sh', ['-s']), () => {})
    try {
        const receipt = shell.run('echo first; printf second; sleep 0.5')
        for (let i = 0; i < 30 && !shell.snapshot(); i++) await Bun.sleep(10)
        expect(shell.snapshot()).toBe('first\n')
        expect((await receipt).output).toBe('first\nsecond')
        expect(shell.snapshot()).toBe('')
    } finally { shell.close() }
})
