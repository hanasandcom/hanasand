import { expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { machineScript } from '../../src/utils/vms/machineScript.ts'

function run(command: string, vm?: string, rows: unknown[] = []) {
    const dir = mkdtempSync(join(tmpdir(), 'command-test-'))
    try {
        writeFileSync(join(dir, 'timeout'), '#!/bin/sh\nshift 3\nexec "$@"\n', { mode: 0o700 })
        writeFileSync(join(dir, 'lxc'), `#!/usr/bin/env python3
import os,sys
if sys.argv[1]=="list": print(os.environ["ROWS"])
else:
    assert sys.argv[4]=="demo" and sys.argv[-1]=="demo" and "su -l" in sys.argv[-3]
    sys.stdout.write(sys.stdin.read())
`, { mode: 0o700 })
        const result = spawnSync('python3', ['-'], { input: machineScript(command, vm), encoding: 'utf8',
            env: { ...process.env, PATH: dir + ':' + process.env.PATH, ROWS: JSON.stringify(rows) } })
        if (result.status !== 0) throw new Error(result.stderr)
        return JSON.parse(result.stdout)
    } finally { rmSync(dir, { recursive: true, force: true }) }
}

test('bounded shell receives stdin and preserves exit status', () => {
    expect(run('printf hello; exit 7')).toMatchObject({ output: 'hello', exitCode: 7 })
    expect(run('printf "%09000d" 0').truncated).toBe(true)
})

test('only a unique running guest receives literal command bytes', () => {
    const vm = { name: 'demo', status: 'Running', config: {} }
    const command = 'echo "$(uname)"'
    expect(run(command, 'demo', [vm]).output).toBe(command)
    expect(run(command, 'demo', [vm, vm]).unavailable).toBe(true)
    expect(run(command, 'demo', [{ ...vm, status: 'Stopped' }]).unavailable).toBe(true)
    expect(() => machineScript(command, 'root')).toThrow()
})
