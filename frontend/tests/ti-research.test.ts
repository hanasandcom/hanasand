import { expect, test } from 'bun:test'
import { selectRows, validReport, type Report } from '../src/app/dashboard/ti/sources/researchModel'

test('matches words across columns without changing the published order', () => {
    const rows = [['APT29', 12, 'campaigns'], ['APT29', 2, 'software'], ['APT29', 5, 'campaigns']]
    expect(selectRows(rows, 'campaigns apt29', 1, 1)).toEqual([rows[2], rows[0]])
    expect(selectRows(rows, '', 1, -1)[0][1]).toBe(12)
    expect(rows[0][1]).toBe(12)
})

test('rejects incomplete reports and malformed rows', () => {
    const report = { studies: {}, version: '0.9', date: '2026-01-01', actors: [], sources: [], changes: [], history: [],
        experiments: [], checks: [], scores: [] } as unknown as Report
    expect(validReport(report)).toBe(true)
    expect(validReport({ ...report, sources: [['missing columns']] })).toBe(false)
    expect(validReport(null)).toBe(false)
})
