import { expect, test } from 'bun:test'
import { publicBrief, supplierBrief } from '../src/app/intelligence/brief'
import { summarize } from '../src/app/intelligence/summary'

const now = Date.parse('2026-01-15T12:00Z')
test('limits supplier terms by date, state and kind and deduplicates', () => {
    const item = { id: '1', matchedTerm: { kind: 'vendor', value: 'ACME' }, firstSeenAt: '2026-01-13T12:00Z' }
    const text = supplierBrief([item, item, { ...item, id: '2', reviewState: 'false_positive' },
        { ...item, id: '3', firstSeenAt: '2026-01-08T12:00Z' },
        { ...item, id: '5', firstSeenAt: '2026-01-15T12:00Z' },
        { ...item, id: '6', firstSeenAt: '2026-01-08T11:59Z' },
        { ...item, id: '4', matchedTerm: { kind: 'domain', value: 'hidden' } }], now)
    expect(text).toContain('acme · 2')
    expect(text).not.toContain('hidden')
    expect(() => supplierBrief(null, now)).toThrow()
})
test('reports public sample separately from recent dates', () => {
    const rows = [{ actor: 'Example', country: 'NO', claimTime: '2026-01-14' }, { actor: 'unknown' }]
    const text = publicBrief(summarize(rows, now), 2, new Date(now).toISOString(), 'live')
    expect(text).toContain('2 public records')
    expect(text).toContain('1 claim')
    expect(text).toContain('Norway (1)')
})
test('includes the first instant and excludes the end of the supplier window', () => {
    const match = { id: 'a', matchedTerm: { kind: 'vendor', value: 'Example' } }
    expect(supplierBrief([{ ...match, firstSeenAt: '2026-01-08T12:00Z' }], now)).toContain('example · 1')
    expect(supplierBrief([{ ...match, firstSeenAt: '2026-01-15T12:00Z' }], now)).not.toContain('example · 1')
})
