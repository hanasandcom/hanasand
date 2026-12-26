import { expect, test } from 'bun:test'
import { monitoringIssueFingerprint } from '../../src/utils/monitoringIssues.ts'

const automation = {
    target_url: 'https://logs.hanasand.com/api/metrics',
    monitoring_type: 'json',
    json_rule: { path: 'current.alert', operator: 'eq', value: true },
}

test('log throughput cases retain one fingerprint while rates and backlog change', () => {
    const first = 'Logs throughput is outside its configured limits: NPPS (incoming load ÷ checked throughput) 0 below 100×; processing rate 0 below 200 logs/s. Pending backlog: 9943432. Check incoming traffic, processing workers, and the pending backlog.'
    const later = 'Logs throughput is outside its configured limits: NPPS (incoming load ÷ checked throughput) 0.5 below 100×; processing rate 24 below 200 logs/s. Pending backlog: 9949000. Check incoming traffic, processing workers, and the pending backlog.'
    expect(monitoringIssueFingerprint(automation, 'failure', first)).toBe(monitoringIssueFingerprint(automation, 'failure', later))
    expect(monitoringIssueFingerprint(automation, 'warning', first)).not.toBe(monitoringIssueFingerprint(automation, 'failure', later))
    expect(monitoringIssueFingerprint({ ...automation, json_rule: { ...automation.json_rule, value: false } }, 'failure', first))
        .not.toBe(monitoringIssueFingerprint(automation, 'failure', later))
})

import { monitoringCause, matchesIncident, selectIncident } from '../../src/utils/monitoringCause.ts'

test('same outage can change transport symptoms, closed and stale episodes require better evidence', async () => {
    const row = { summary: 'Connection refused.', inactive: false, stale: false, fingerprint: 'old', correlation_key: 'family' }
    const timeout = monitoringCause('Connection timed out after 10 seconds.')
    expect(matchesIncident(row, timeout)).toBe(true)
    expect(matchesIncident({ ...row, inactive: true }, timeout)).toBe(false)
    expect(matchesIncident({ ...row, stale: true }, monitoringCause(row.summary))).toBe(false)
    const query = (async () => ({ rows: [{ ...row, inactive: true }] })) as never
    const next = await selectIncident(query, 'family', 'old', 'failure', 'HTTP 503', 'r', 'a')
    expect(next.key).not.toBe('family')
    expect(next.fingerprint).not.toBe('old')
    expect(await selectIncident(query, 'family', 'old', 'failure', 'connect ECONNREFUSED 192.0.2.1:443', 'r2', 'a'))
        .toEqual({ key: 'family', fingerprint: 'old' })
})

test('throughput distinguishes changing limits from fluctuating samples and stale consequences', () => {
    const title = 'Logs throughput is outside its configured limits: '
    const key = (message: string) => monitoringIssueFingerprint(automation, 'failure', title + message)
    const first = 'incoming event rate 177 above 100 events/s; processing rate 100 below 200 logs/s'
    const second = first.replace('177', '156').replace('rate 100', 'rate 144')
    expect(key(first)).toBe(key(second))
    expect(key(first)).not.toBe(key('processing rate 100 below 200 logs/s'))
    const row = { summary: title + first, inactive: true, stale: false, fingerprint: 'old', correlation_key: 'family' }
    expect(matchesIncident(row, monitoringCause(title + second))).toBe(true)
    expect(matchesIncident({ ...row, stale: true }, monitoringCause(title + second))).toBe(false)
    expect(matchesIncident(row, 'HTTP 503')).toBe(false)
})

test('the same gateway status alone cannot reopen a resolved outage', () => {
    const summary = 'Log throughput thresholds received HTTP 503 from the target. Check the endpoint and required dependencies.'
    const row = { summary, inactive: false, stale: false, fingerprint: 'old', correlation_key: 'family' }
    expect(matchesIncident(row, summary)).toBe(true)
    expect(matchesIncident({ ...row, inactive: true }, summary)).toBe(false)
    expect(matchesIncident({ ...row, stale: true }, summary)).toBe(false)
})
