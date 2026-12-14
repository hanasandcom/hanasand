import { expect, test } from 'bun:test'
import { recoveryChecks, recoveryCheckMessage } from '../../src/utils/recoveryMonitoring.ts'
import { monitoringIssueFingerprint } from '../../src/utils/monitoringIssues.ts'
import { correlationKey } from '../../src/utils/monitoringCorrelation.ts'
import { needsSystemAutomationAccess, automationReadScope } from '../../src/utils/automationAccess.ts'

const now = Date.now()
const rule = { path: 'ovh_replica.failed', operator: 'eq' as const, value: true, aggregate: 'first' as const }
const state = { sampledAt: now / 1000, database: { slots: [{ slot: 'hanasand_ovh_standby', walStatus: 'lost', active: false, lagBytes: null }] },
    backupReceipt: { receivedAt: new Date(now - 37 * 3600_000).toISOString() }, backupJob: { status: 'failed' } }

test('replication and backup failures remain separate even when services respond', () => {
    const checks = recoveryChecks(state, now)
    expect(checks.ovh_replica).toEqual({ failed: true, message: 'WAL replication lost. Restore the replica from a backup.' })
    expect(checks.backup).toEqual({ failed: true, message: 'No backup taken in 36 hours.' })
    expect(recoveryCheckMessage(checks, rule, false)).toBe(checks.ovh_replica.message)
    expect(recoveryCheckMessage(checks, rule, true)).toBeNull()
})

test('missing or stale observations never report recovery', () => {
    expect(() => recoveryChecks({ ...state, sampledAt: (now - 61000) / 1000 }, now)).toThrow('Recovery monitoring is unavailable.')
    expect(recoveryChecks({ ...state, database: {} }, now).ovh_replica.failed).toBe(true)
    expect(recoveryChecks({ ...state, database: {}, backups: { restoreSlots: ['hanasand_ovh_standby'] } }, now).ovh_replica.message).toContain('WAL replication lost')
})

test('recovery requires an active caught-up slot and a successful recent backup', () => {
    const recovered = { ...state, database: { slots: [{ slot: 'hanasand_ovh_standby', walStatus: 'reserved', active: true, lagBytes: 0 }] },
        backupReceipt: { receivedAt: new Date(now).toISOString() }, backupJob: { status: 'verified' } }
    expect(recoveryChecks(recovered, now).ovh_replica.failed).toBe(false)
    expect(recoveryChecks(recovered, now).backup.failed).toBe(false)
    expect(recoveryChecks({ ...recovered, backupJob: { status: 'failed' } }, now).backup.failed).toBe(true)
})

test('changing failure detail keeps the same case and cooldown', () => {
    const monitor = { target_url: 'system:recovery', monitoring_type: 'json' as const, json_rule: rule }
    expect(monitoringIssueFingerprint(monitor, 'failure', 'OVH replica is not up to date.'))
        .toBe(monitoringIssueFingerprint(monitor, 'failure', 'WAL replication lost. Restore the replica from a backup.'))
    expect(monitoringIssueFingerprint(monitor, 'failure', 'unavailable')).not.toBe(monitoringIssueFingerprint({ ...monitor, json_rule: { ...rule, path: 'backup.failed' } }, 'failure', 'unavailable'))
})

test('legacy resilience endpoint keeps replica issue identity after the recovery rename', async () => {
    const legacy = { target_url: 'system:resilience', monitoring_type: 'json' as const, json_rule: rule }
    const current = { ...legacy, target_url: 'system:recovery' }
    const message = 'OVH replica is not up to date.'
    const oldFingerprint = monitoringIssueFingerprint(legacy, 'failure', message)
    const newFingerprint = monitoringIssueFingerprint(current, 'failure', message)
    expect(newFingerprint).toBe(oldFingerprint)
    const query = async () => ({ rows: [{ relation: null }] })
    const oldKey = await correlationKey(query as any, legacy as any, oldFingerprint, 'failure', message)
    const newKey = await correlationKey(query as any, current as any, newFingerprint, 'failure', message)
    expect(newKey).toBe(oldKey)
})

test('recovery monitoring is restricted to administrators', () => {
    expect(needsSystemAutomationAccess({ actionType: 'agent_prompt', targetUrl: 'system:recovery', organizationId: null, modelName: null })).toBe(true)
    expect(automationReadScope('a', '$1', '$2')).toContain('a.target_url IS DISTINCT FROM \'system:recovery\'')
})


test('brief replica lag gets one minute, while sustained lag and outages fail', () => {
    const slot = { slot: 'hanasand_inspur_standby', walStatus: 'reserved', active: true, lagBytes: 8_000_000, lagSince: now / 1000 }
    const check = (overrides = {}, elapsed = 0) => recoveryChecks({ sampledAt: (now + elapsed) / 1000,
        database: { slots: [{ ...slot, ...overrides }] } }, now + elapsed).inspur_replica
    expect(check()).toEqual({ failed: false, message: 'Inspur replica is catching up.' })
    expect(check({}, 59_999).failed).toBe(false)
    expect(check({}, 60_000).failed).toBe(true)
    expect(check({ lagBytes: 1_048_576 }, 60_000)).toEqual({ failed: false, message: 'Inspur replica is up to date.' })
    for (const overrides of [{ active: false }, { walStatus: 'lost' }, { lagBytes: null }, { lagBytes: NaN },
        { lagBytes: -1 }, { lagSince: undefined }, { lagSince: NaN }, { lagSince: (now + 1) / 1000 }]) {
        expect(check(overrides).failed).toBe(true)
    }
    expect(recoveryChecks({ sampledAt: now / 1000, database: { slots: [slot] },
        backups: { restoreSlots: [slot.slot] } }, now).inspur_replica.failed).toBe(true)
})
