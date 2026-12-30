import { expect, test } from 'bun:test'
import { reviewAdvice, summarize } from '../src/app/executive-reports/summary'
import { reviewCalendar } from '../src/app/executive-reports/schedule'

const now = Date.parse('2026-06-01T09:00:00Z')
const day = 86400000

function match(id: string, value: string, age: number, reviewState = 'new') {
    return {
        id, matchedTerm: { kind: 'vendor' as const, value }, severity: 'high' as const,
        reviewState, firstSeenAt: new Date(now - age * day).toISOString(),
    }
}

test('prioritized suppliers are grouped by normalized term and compared across exclusive windows', () => {
    const report = summarize([
        match('1', 'ACME ', 7), match('1', 'acme', 7), match('2', 'acme', 14),
        match('3', 'Other', 1, 'resolved'), match('4', 'Other', 1, 'suppressed'),
        match('5', 'Other', 1, 'false_positive'), match('6', 'Other', 0),
        { ...match('7', 'Other', 2), deliveryState: 'muted' },
    ], now, 7)
    expect(report.suppliers).toEqual([
        { term: 'acme', now: 1, before: 1, openPriority: 1 },
        { term: 'other', now: 3, before: 0, openPriority: 0 },
    ])
    expect(report.openPriority).toBe(1)
    expect(reviewAdvice(report)).toContain('Start with acme')
})

test('current non-vendor and undated matches do not create fictitious supplier exposure', () => {
    const report = summarize([
        { ...match('1', 'company', 1), matchedTerm: { kind: 'company', value: 'internal' } },
        { ...match('2', 'unknown', 1), firstSeenAt: 'unknown' },
    ], now, 30)
    expect(report.suppliers).toHaveLength(0)
    expect(report.undated).toBe(1)
    expect(report.openPriority).toBe(1)
    expect(reviewAdvice(report)).toContain('assign an owner')
    expect(reviewAdvice(summarize([], now, 7))).toContain('No new matches')
})

test('future review cadence is independent of report period and contains no customer data', () => {
    const weekly = reviewCalendar(30, now + day, 'weekly', now)
    expect(weekly).toContain('DTSTART:20260602T090000Z\r\n')
    expect(weekly).toContain('RRULE:FREQ=WEEKLY\r\n')
    expect(weekly).toContain('URL:https://hanasand.com/executive-reports?days=30\r\n')
    expect(reviewCalendar(7, Date.parse('2026-07-31T14:00:00Z'), 'monthly', now)).toContain('FREQ=MONTHLY;BYMONTHDAY=31,-1;BYSETPOS=1')
    expect(reviewCalendar(7, now, 'weekly', now)).toBeNull()
    expect(reviewCalendar(7, NaN, 'weekly', now)).toBeNull()
    expect(reviewCalendar(8, now + day, 'weekly', now)).toBeNull()
})
