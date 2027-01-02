import { expect, mock, test } from 'bun:test'
import type { deliverDiscordWebhookFile } from '../../src/utils/alerts/discordWebhookFile.ts'

let enabled = false
let claims = 0
let deliveries = 0
let delivered: unknown[] = []
let ready = true
let currentRun = 'run-1'
mock.module('../../src/utils/db.ts', () => ({
    default: async (sql: string) => {
        if (sql.startsWith('SELECT id, status, warning, completed_at')) return { rows: [
            { id: currentRun, status: 'failed', completed_at: new Date(120_000) },
            ...(ready ? [{ id: 'prior', status: 'failed', completed_at: new Date(0) }] : []),
        ] }
        if (sql.startsWith('SELECT notifications_enabled')) return { rows: [{ notifications_enabled: enabled, kind: 'failure', summary: 'HTTP 503', occurrences: 2, first_seen_at: '2026-09-07T18:00:00Z', last_seen_at: '2026-09-07T18:01:00Z' }] }
        if (sql.startsWith('INSERT INTO monitoring_issue_notifications')) claims++
        return { rows: [{ issue_id: '1' }] }
    },
    withTransaction: async (work: (query: (sql: string) => Promise<unknown>) => Promise<unknown>) => work(async sql => {
        if (sql.startsWith('INSERT INTO monitoring_issue_notifications')) claims++
        if (sql.startsWith('SELECT correlation_key, fingerprint, summary')) return { rows: [] }
        return { rows: sql.startsWith('INSERT') ? [{ id: '1' }] : [{}] }
    }),
}))
const { recordMonitoringOutcome } = await import('../../src/utils/monitoringIssues.ts')
import type { AutomationRow } from '../../src/utils/automations.ts'

test('case notification preference suppresses delivery until re-enabled', async () => {
    const automation = { id: 'monitor', monitoring_type: 'fetch', target_url: 'https://example.test', notify_on: 'failure', notification_destinations: ['destination'] } as AutomationRow
    const deliver: typeof deliverDiscordWebhookFile = async (...args) => {
        delivered = args
        deliveries++
        return { id: 'receipt' }
    }
    await recordMonitoringOutcome(automation, 'run-1', 'failure', 'HTTP 503', undefined, deliver)
    expect(claims).toBe(0)
    expect(deliveries).toBe(0)
    enabled = true
    ready = false
    currentRun = 'run-2'
    await recordMonitoringOutcome(automation, 'run-2', 'failure', 'HTTP 503', undefined, deliver)
    expect(claims).toBe(0)
    ready = true
    await recordMonitoringOutcome(automation, 'run-2', 'failure', 'HTTP 503', undefined, deliver)
    expect(claims).toBe(1)
    expect(deliveries).toBe(1)
    expect(delivered).toMatchObject(['destination', '[HA-1](https://hanasand.com/cases/HA-1)', true, [{ url: 'https://hanasand.com/cases/HA-1', description: 'HTTP 503' }]])
})
