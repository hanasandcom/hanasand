import { expect, test } from 'bun:test'
import { incidentComparison, incidentRevision } from '../src/app/dashboard/activity/incidentSignals'

test('only one current release on the selected VM and service is evidence', () => {
    const row = { vm_name: 'web', service_name: 'shop', live: true, status: 'current', revision: 'a'.repeat(40) }
    const find = (rows: typeof row[]) => incidentRevision(rows, 'web', 'shop')
    expect(find([row, { ...row, vm_name: 'dev' }])).toBe(row.revision)
    expect(find([row, row])).toBeNull()
    expect(find([{ ...row, service_name: 'other' }])).toBeNull()
    expect(find([{ ...row, revision: 'private data' }])).toBeNull()
    expect(find([{ ...row, live: false }])).toBeNull()
})

test('comparison preserves actual zeros, omits missing readings and rejects mismatched time windows', () => {
    const before = {
        hours: 1, capturedAt: '2026-01-01T10:00Z', revision: null, monitorFailures: null, logs: null,
        signals: { resources: { samples: 0, peak_cpu: 0, peak_ram: null } },
    }
    const after = { ...before, capturedAt: '2026-01-01T11:00Z', monitorFailures: 0,
        logs: { sampled: 2, severe: 0, afterLaunch: null },
        signals: { resources: { samples: 12, peak_cpu: 0, peak_ram: 42 } } }
    expect(incidentComparison(before, after).map(row => row.after)).toEqual(['—', '0 / 2', 0, '0%', '42%'])
    expect(incidentComparison(before, after).every(row => row.before === '—')).toBe(true)
    expect(incidentComparison(after, before)).toEqual([])
    expect(incidentComparison(before, { ...after, hours: 6 })).toEqual([])
})
