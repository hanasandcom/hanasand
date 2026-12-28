import { expect, test } from 'bun:test'
import { caseCardTime, date } from '../src/app/dashboard/cases/caseDate'

test('case cards show elapsed time only on the same local day', () => {
    const now = new Date(2026, 11, 28, 3, 33).getTime()
    const ago = (minutes: number) => new Date(now - minutes * 60000).toISOString()
    expect(caseCardTime(ago(0), now)).toBe('just now')
    expect(caseCardTime(ago(1), now)).toBe('1 minute ago')
    expect(caseCardTime(ago(10), now)).toBe('10 minutes ago')
    expect(caseCardTime(ago(60), now)).toBe('1 hour ago')
    expect(caseCardTime(ago(120), now)).toBe('2 hours ago')
    expect(caseCardTime(ago(214), now)).toBe(date(ago(214)))
    expect(caseCardTime(ago(-1), now)).toBe(date(ago(-1)))
    expect(caseCardTime(undefined, now)).toBe('—')
})
