import { expect, test } from 'bun:test'
import { relatedSearches, searchView } from '../src/utils/ti/relatedSearches'
import { actorSummary } from '../src/utils/ti/actorSummary'
import type { TiSearchResponse } from '../src/utils/ti/search'

const empty: TiSearchResponse = {
    query: 'helloworld', queryKind: 'free_text', mode: 'scraper', generatedAt: '', status: 'ready',
    summary: 'No captured evidence.', sources: [], recentActivity: [], aliases: [], targets: [], ttps: [], notes: [], datasets: [], confidence: 0,
}

test('empty searches cannot produce actor profiles or mask collection and service states', () => {
    for (const queryKind of ['free_text', 'actor', 'organization', 'cve'] as const) {
        expect(searchView({ ...empty, queryKind })).toBe('empty')
    }
    expect(searchView({ ...empty, status: 'searching' })).toBe('loading')
    expect(searchView({ ...empty, status: 'unavailable' })).toBe('unavailable')
    expect(searchView({ ...empty, status: 'metadata_review' })).toBe('limited')
    expect(searchView({ ...empty, recentActivity: [{ title: 'Mention', confidence: 1, detail: '', date: '', sourceIds: [] }] })).toBe('evidence')
    expect(actorSummary({ name: 'Microsoft' })).not.toContain('threat actor')
})

const now = Date.parse('2026-12-22T00:00:00Z')
const cve = { id: 'CVE-2026-12345', description: 'An issue in Hello World', score: 8, published: now - 86400000 }
const rows = [{ actor: 'Other', company: 'Example' }, { actor: 'Hello Wolves', company: 'Hello World Ltd' }]

test('ranks actor, company and CVE independently and prioritizes mentions', () => {
    const items = relatedSearches('helloworld', rows, [{ ...cve, id: 'CVE-2026-9999', description: 'Different', score: 10 }, cve], now)
    expect(items.map(item => item.name)).toEqual(['Hello Wolves', 'Hello World Ltd', cve.id])
    expect(items[2].label).toBe('Related CVE')
    expect(relatedSearches('helloworle', [], [{ ...cve, description: 'helloworld' }], now)[0].label).toBe('Related CVE')
})

test('unrelated fallback is recent and severe, never the original search', () => {
    const invalid = [{ ...cve, score: 6.9 }, { ...cve, published: now - 15 * 86400000 }, { ...cve, published: now + 1 }]
    expect(relatedSearches('unrelated', [], invalid, now)).toEqual([])
    expect(relatedSearches('unrelated', [], [...invalid, cve], now)[0].label).toBe('Recent high-severity CVE')
    expect(relatedSearches(cve.id, [], [cve], now)).toEqual([])
    expect(relatedSearches('other', [{ actor: 'Other', company: 'Unknown' }], [], now)).toEqual([])
})
