import { expect, test } from 'bun:test'
import { diagnosis, matchingCheck, operations, publicCheck } from '../src/app/dashboard/activity/operations'
import type { AgentAutomation } from '../src/utils/automations/client'

const run = { id: 'old', ownerId: 'a', repositoryId: 'repo', vmName: 'web-01', serviceName: 'api', status: 'running',
    createdAt: '2026-01-02T00:00:00Z', updatedAt: '2026-01-03T00:00:00Z', healthcheckUrl: 'http://127.0.0.1:80',
    previewUrl: 'https://api.example.org/', accessPolicy: 'owner_only' } as const

test('replacement by another owner hides a stale target even if an earlier run updated later', () => {
    expect(operations([run, { ...run, ownerId: 'b', id: 'new', createdAt: '2026-01-02T01:00:00Z' }], [], 'a')).toEqual([])
    expect(operations([{ ...run, serviceName: 'bad\ncommand' }], [], 'a')).toEqual([])
    const [target] = operations([run], [], 'a')
    expect(target.endpoint).toBe('')
    expect(diagnosis(target, 6, 'Logs unavailable')).toContain('api on web-01')
    expect(diagnosis(target, 6, 'Logs unavailable')).toContain('read-only')
})

test('monitoring never imports loopback probes, credentials, query secrets or private preview URLs', () => {
    for (const url of ['http://127.0.0.1', 'https://10.0.0.1/', 'https://u:p@app.example.org/',
        'https://app.example.org/?token=secret', 'https://app.example.org/internal/key', 'https://host.internal/']) {
        expect(publicCheck(url)).toBe('')
    }
    expect(publicCheck('https://APP.example.org/health')).toBe('https://app.example.org/health')
    expect(operations([{ ...run, accessPolicy: 'public_preview' }], [], 'a')[0].endpoint).toBe(run.previewUrl)
})

test('reuses only equivalent recurring checks', () => {
    const check = { targetUrl: 'https://api.example.org', status: 'active', scheduleKind: 'interval',
        monitoringType: 'fetch' } as AgentAutomation
    expect(matchingCheck([check], run.previewUrl)).toBe(check)
    expect(matchingCheck([{ ...check, status: 'paused' }, { ...check, expectedDown: true }], run.previewUrl)).toBeUndefined()
})
