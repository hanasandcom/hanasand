import { expect, test } from 'bun:test'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { agentCheck, installAgentRecovery } from '../../src/utils/vms/guestAgentRecovery.ts'
import { vmSetupUserData } from '../../src/utils/vms/vmSetupUserData.ts'

test('boot timer is persistent and recovery only starts a stopped or failed agent', () => {
    expect(agentCheck).not.toContain('/dev/lxd/sock')
    expect(agentCheck).not.toContain('restart')
    const cloud = vmSetupUserData('test-vm', { services: [] })
    expect(cloud).toContain('systemctl enable --now hanasand-agent-check.timer')
    expect(cloud).toContain('OnUnitInactiveSec=30s')
    expect(Bun.spawnSync(['sh', '-n', '-c', installAgentRecovery]).exitCode).toBe(0)
    const dir = mkdtempSync(join(tmpdir(), 'agent-check-'))
    try {
        writeFileSync(join(dir, 'systemctl'), '#!/bin/sh\nif [ "$1" = show ]; then echo "$STATE"; else echo "$@"; fi\n', { mode: 0o755 })
        for (const state of ['active', 'unknown', 'failed', 'inactive', 'activating', 'deactivating', 'reloading']) {
            const result = Bun.spawnSync(['sh', '-c', agentCheck], { env: { PATH: dir + ':/bin', STATE: state } })
            expect(result.exitCode).toBe(0)
            expect(result.stdout.toString().trim()).toBe(['failed', 'inactive'].includes(state) ? '--no-block --job-mode=fail start lxd-agent.service' : '')
        }
    } finally {
        rmSync(dir, { recursive: true, force: true })
    }
})
