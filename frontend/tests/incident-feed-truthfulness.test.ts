import { expect, test } from 'bun:test'
import { incidentFeedFallback, normalizeIncidentFeed } from '@/app/incidentFeed'
import { feedAfterFailedInitialCheck } from '@/app/homepageActivityFeedState'

test('empty incident fallbacks keep real timestamps and explicit service state', () => {
    expect(incidentFeedFallback('checking', 10)).toMatchObject({ generatedAt: '', status: 'checking', items: [] })
    expect(incidentFeedFallback('unavailable', 10)).toMatchObject({
        generatedAt: '',
        status: 'unavailable',
        items: [],
    })
    expect(normalizeIncidentFeed({ items: [] })).toMatchObject({ generatedAt: '', status: 'unavailable' })
    expect(normalizeIncidentFeed({ generatedAt: '2026-08-09T00:00:00.000Z', status: 'stale', items: [] })).toMatchObject({
        generatedAt: '2026-08-09T00:00:00.000Z',
        status: 'stale',
    })
})

test('a failed initial check moves an empty homepage feed to unavailable', () => {
    const initial = incidentFeedFallback('checking', 10)
    expect(feedAfterFailedInitialCheck(initial, [])).toMatchObject({
        generatedAt: '',
        status: 'unavailable',
        items: [],
    })
})

test('a failed refresh preserves persisted rows and their stale state', () => {
    const row = { id: 'saved', actor: 'Actor', company: 'Company', claimedData: 'Data', claimedDataSize: 'Small', status: 'unverified' }
    const cached = normalizeIncidentFeed({ status: 'stale', items: [row] })
    expect(feedAfterFailedInitialCheck(cached, cached.items)).toBe(cached)
    expect(cached).toMatchObject({ status: 'stale', items: [{ id: 'saved', company: 'Company' }] })
})
