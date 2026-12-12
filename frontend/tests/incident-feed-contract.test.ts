import assert from 'node:assert/strict'
import { test } from 'bun:test'
import { normalizeIncidentFeed } from '../src/app/incidentFeed'

test('normalizes incident feed records and company names', () => {
    const feed = normalizeIncidentFeed({
        status: 'live',
        items: [
            { id: 'capture-1', actor: 'Actor One', company: 'Company One' },
            { id: 'capture-2', company: 'Company Two' },
            { company: 'Company Three' },
        ],
    })

    assert.deepEqual(feed.items.map(item => item.id), ['capture-1'])
    assert.equal(feed.items[0]?.status, 'unverified')

    const names = [
        ['Wellness%20Partners%20network(combined%20revenue)', 'Wellness Partners network(combined revenue)'],
        ['Asfaltos%20y%20Pavimentos%20S.A.%20(Asfalpasa)', 'Asfaltos y Pavimentos S.A. (Asfalpasa)'],
        ['M%C3%BCller%20%26%20Sons', 'Müller & Sons'],
        ['https%3A%2F%2Fexample.com%2F', 'https://example.com/'],
        ['100% Wellness%20Partners', '100% Wellness Partners'],
        ['Company%ZZ%20Name%FF', 'Company%ZZ Name%FF'],
        ['A+B Partners (50%)', 'A+B Partners (50%)'],
        ['Literal%2520Name', 'Literal%20Name'],
    ]
    for (const [company, expected] of names) {
        const normalized = normalizeIncidentFeed({ items: [{ id: 'capture%20id', actor: 'Actor', company }] })
        assert.equal(normalized.items[0]?.company, expected)
        assert.equal(normalized.items[0]?.id, 'capture%20id')
    }
})
