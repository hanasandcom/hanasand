import { expect, test } from 'bun:test'
import { recordServiceCheckCase } from '../../src/utils/status/serviceCheckCase.ts'

test('database observations create scoped case events for failures, warnings and recovery without scheduling duplicate checks', async () => {
    const writes: { sql: string, values: unknown[] }[] = []
    const outcomes: unknown[][] = []
    const query = async (sql: string, values: unknown[] = []) => {
        writes.push({ sql, values })
        return { rows: sql.startsWith('SELECT') ? [{ id: values[0], owner_id: 'owner', organization_id: 'org' }] : [] }
    }
    for (const status of ['down', 'degraded', 'up'] as const) {
        await recordServiceCheckCase('database', 'Database dashboard', { status, checkedAt: `2026-09-19T10:00:0${outcomes.length}Z`, latencyMs: 50, message: status }, query as never, async (...args) => { outcomes.push(args) })
    }
    expect(outcomes.map(args => args[2])).toEqual(['failure', 'warning', null])
    expect(new Set(outcomes.map(args => (args[0] as { id: string }).id)).size).toBe(1)
    expect(writes[0].sql).toContain('organization_id IS NOT NULL')
    expect(writes[0].sql).toContain('notification_destinations, NULL')
    expect(writes[0].sql).toContain('\'active\', \'agent_prompt\'')
    expect(writes.filter(w => w.sql.includes('INSERT INTO agent_automation_runs'))).toHaveLength(3)
    expect(writes.filter(w => w.sql.includes('SET status = \'active\', next_run_at = NULL'))).toHaveLength(3)
})

test('missing monitoring owner is a visible error, not a silently dropped case', async () => {
    await expect(recordServiceCheckCase('database', 'Database dashboard', { status: 'down', checkedAt: new Date().toISOString(), latencyMs: 0, message: 'Failed' }, (async () => ({ rows: [] })) as never)).rejects.toThrow('Case monitoring is not configured')
})

test('public search observations keep their stable monitoring identity', async () => {
    const writes: { sql: string, values: unknown[] }[] = []
    let outcome: unknown[] = []
    const query = async (sql: string, values: unknown[] = []) => {
        writes.push({ sql, values })
        return { rows: sql.startsWith('SELECT') ? [{ id: 'monitor-public-search', owner_id: 'owner' }] : [] }
    }
    await recordServiceCheckCase('threat-intelligence', 'Public search', {
        status: 'down', checkedAt: '2026-09-19T10:00:00Z', latencyMs: 25, message: 'Search unavailable',
    }, query as never, async (...args) => { outcome = args })
    expect(writes[0].values).toEqual(['monitor-public-search'])
    expect(writes.some(write => write.sql.startsWith('INSERT INTO agent_automations'))).toBe(false)
    expect(outcome[1]).toBe('public-search:2026-09-19T10:00:00Z')
    expect(outcome[2]).toBe('failure')
})

test('scheduled job identity survives display-name changes and uses the system-only target', async () => {
    const writes: unknown[][] = []
    const query = async (sql: string, values: unknown[] = []) => {
        if (sql.startsWith('INSERT INTO agent_automations')) writes.push(values)
        return { rows: sql.startsWith('SELECT') ? [{ id: values[0], owner_id: 'owner', organization_id: 'org' }] : [] }
    }
    for (const name of ['Old name', 'New name']) await recordServiceCheckCase('scheduled-jobs', name, {
        checkId: 'job-a', status: 'down', checkedAt: new Date().toISOString(), latencyMs: 0, message: 'Blocked',
    }, query as never, async () => {})
    expect(writes[0][0]).toBe(writes[1][0])
    expect(writes[0][3]).toBe('system:cron:job-a')
})

test('records every scraper probe but only opens a case on three consecutive transport failures', async () => {
    const samples: { id: string, status: string, error: string }[] = []
    const outcomes: unknown[] = []
    const query = async (sql: string, values: string[]) => {
        if (sql.includes('INSERT INTO agent_automation_runs')) samples.unshift({ id: values[0], status: values[3], error: values[6] })
        if (sql.includes('SELECT id, status, error')) return { rows: samples.slice(0, 3) }
        return { rows: [{ id: values[0], owner_id: 'owner' }] }
    }
    for (const status of ['down', 'down', 'up', 'down', 'down', 'down', 'up'] as const) {
        await recordServiceCheckCase('scheduled-jobs', 'TI scraper monitoring endpoints', {
            checkId: 'ti-scraper-availability', status, checkedAt: new Date(samples.length * 60000).toISOString(),
            latencyMs: 0, message: status === 'up' ? 'Ready' : 'TI scraper returned 503 (service_starting)',
        }, query as never, async (...args) => { outcomes.push(args[2]) })
    }
    expect(samples).toHaveLength(7)
    expect(outcomes).toEqual([null, 'failure', null])
})

test('a scraper deployment defers transport cases only, retaining evidence, real failures and recovery', async () => {
    const outcomes: unknown[] = []
    let deploying = true
    let writes = 0
    const query = async (sql: string, values: string[]) => {
        if (sql.includes('INSERT INTO agent_automation_runs')) writes++
        if (sql.includes('SELECT id, status, error')) return { rows: Array(3).fill({ id: values[0] + ':' + values[1], status: 'failed', error: 'TI scraper returned 503' }) }
        if (sql.includes('monitoring_json_snapshots')) return { rows: deploying ? [{ deploying: 1 }] : [] }
        return { rows: [{ id: values[0], owner_id: 'owner' }] }
    }
    for (const message of ['TI scraper unreachable: timeout', 'TI scraper returned 503 (service_starting)', 'worker stopped', 'Ready', 'TI scraper returned 503']) {
        await recordServiceCheckCase('scheduled-jobs', 'TI scraper monitoring endpoints', {
            checkId: 'ti-scraper-availability', status: message === 'Ready' ? 'up' : 'down',
            checkedAt: new Date(writes * 60000).toISOString(), latencyMs: 0, message,
        }, query as never, async (...args) => { outcomes.push(args[2]) })
        if (message === 'Ready') deploying = false
    }
    expect(writes).toBe(5)
    expect(outcomes).toEqual(['failure', null, 'failure'])
})

test('one scraper outage keeps its identity as the response changes', async () => {
    const { monitoringCause } = await import('../../src/utils/monitoringCause.ts')
    expect(monitoringCause('9 TI checks unavailable. TI scraper unreachable: timed out')).toBe(
        monitoringCause('8 TI checks unavailable. TI scraper returned 503 (service_starting) Jobs: Public TI'))
})
