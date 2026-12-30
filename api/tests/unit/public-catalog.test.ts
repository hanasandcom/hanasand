import { expect, test } from 'bun:test'
import { publicActorIdentity } from '../../src/handlers/ti/publicActorIdentity.ts'

test('only a unique current group can publish catalog evidence', () => {
    const row = {
        canonicalName: 'Example', catalogId: 'mitre-attack-enterprise', externalId: 'G9999', status: 'current',
        associatedNames: ['Example alias'], tenantId: 'private', description: 'Profile',
        catalogEntries: [{ id: 'T1000', name: 'Example technique' }, { id: '../', name: 'bad' }],
        referenceSources: [{ name: 'bad', url: 'javascript:void(0)' }, { name: 'report', url: 'https://example.org/report' }],
    }
    const project = (...candidates: unknown[]) => publicActorIdentity({ candidates })
    expect(project(row)?.candidates[0]).toMatchObject({
        associatedNames: ['Example alias'], catalogEntries: [row.catalogEntries[0]], referenceSources: [row.referenceSources[1]],
    })
    expect(project(row)?.candidates[0]).not.toHaveProperty('tenantId')
    expect(project(row, row)?.candidates[0]).not.toHaveProperty('description')
    expect(project({ ...row, status: 'retired' })).toBeUndefined()
})

test('public claim aggregates exclude raw fields, contradictory rankings and ambiguous identities', () => {
    const row = {
        canonicalName: 'Example', catalogId: 'ransomware-live-current-operations', externalId: 'ransomwarelive:example',
        status: 'current', checkedAt: '2025-03-03', history: {
            count: 3, first: '2024-02-01', last: '2025-02-01', located: 2, classified: 1, raw: 'private',
            countries: [{ name: 'NO', count: 2 }, { name: 'GB', count: 3 }],
        },
    }
    const publicRow = publicActorIdentity({ candidates: [row] })?.candidates[0]
    expect(publicRow?.history.countries).toEqual([{ name: 'NO', count: 2 }])
    expect(publicRow?.history).not.toHaveProperty('raw')
    expect(publicActorIdentity({ candidates: [row, row] })?.candidates[0]).not.toHaveProperty('history')
})

test('only publish complete UTC periods with consistent counts', () => {
    const project = (recent: number, through: string) => publicActorIdentity({ candidates: [{
        canonicalName: 'Example', catalogId: 'ransomware-live-current-operations', externalId: 'ransomwarelive:example',
        status: 'current', checkedAt: '2026-03-01T12:00:00Z', history: {
            count: 4, first: '2024-02-01', last: '2026-02-28', comparison: { through, recent, previous: 1, privateNotes: 'private' },
        },
    }] })?.candidates[0].history.comparison
    expect(project(3, '2026-02-28')).toEqual({ through: '2026-02-28', recent: 3, previous: 1 })
    expect(project(4, '2026-02-28')).toBeUndefined()
    expect(project(3, '2026-03-01')).toBeUndefined()
})

import { publicOperationHistory } from '../../src/handlers/ti/publicOperationHistory.ts'
test('observations remain distinct from historical claims and expire at UTC midnight', () => {
    const through = new Date(Date.now() - 86400000).toISOString().slice(0, 10)
    const observedComparison = { basis: 'rss', recent: 4, previous: 5, through, privateNotes: 'private' }
    const history = { first: '2024-01-01', last: '2024-01-02', count: 2, observedComparison }
    const project = () => publicOperationHistory({ history, checkedAt: '2024-01-03T00:00:00Z' })?.comparison
    expect(project()).toEqual({ basis: 'rss', recent: 4, previous: 5, through })
    observedComparison.through = '2024-01-02'
    expect(project()).toBeUndefined()
})
