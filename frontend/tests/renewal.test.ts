import { expect, test } from 'bun:test'
import { reminder } from '../src/app/dashboard/subscription/receipts'

test('one calendar alert three days before the exact renewal instant', () => {
    const now = Date.parse('2026-12-30T10:00:00Z')
    const event = reminder('2027-01-30T11:43:25+01:00', now)
    expect(event).toContain('DTSTART:20270130T104325Z\r\n')
    expect(event).toContain('TRIGGER:-P3D')
    expect(event).not.toContain('RRULE')
    expect(reminder('invalid', now)).toBeNull()
    expect(reminder('2026-12-01T00:00:00Z', now)).toBeNull()
})
