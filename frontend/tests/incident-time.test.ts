import { expect, test } from 'bun:test'
import { dedupeItems, incidentTime, mergeIncidentFeedItems, type IncidentFeedItem } from '../src/app/incidentFeed'

test('orders cached and paginated claims by displayed time, including late backfills', () => {
    const row = (id: string, claimTime?: string, collectedAt?: string) =>
        ({ id, claimTime, collectedAt } as IncidentFeedItem)
    const old = row('old', '2026-12-01', '2026-12-28')
    const recent = row('recent', '2026-12-26')
    const fallback = row('fallback', 'invalid', '2026-12-20')
    expect(incidentTime(old)).toBe(Date.parse('2026-12-01'))
    expect(dedupeItems([old, recent])).toEqual([recent, old])
    for (const mode of ['append', 'replace'] as const) {
        expect(mergeIncidentFeedItems([row('unknown'), old], [fallback, recent, old], mode)
            .map(item => item.id)).toEqual(['recent', 'fallback', 'old', 'unknown'])
    }
})
