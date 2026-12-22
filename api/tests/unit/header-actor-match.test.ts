import { actorIntent } from '../../src/handlers/ti/actorIntent'
import { expect, test } from 'bun:test'
import { matchedActorNames } from '../../src/handlers/ti/publicApi'
import { searchResult } from '../helpers/public-ti-v1'

test('header matches only confirmed actors and returns no evidence or internal details', () => {
    const result = { ...searchResult, queryKind: 'actor' as const, status: 'partial' as const }
    expect(matchedActorNames(result)).toEqual([{ name: 'APT29' }])
    expect(matchedActorNames({ ...result, status: 'searching' })).toEqual([])
    expect(matchedActorNames({ ...result, queryKind: 'organization' })).toEqual([])
    expect(matchedActorNames({ ...result, sources: [] })).toEqual([])
    expect(matchedActorNames(null)).toEqual([])
})

test('actor intent accepts only names copied from the submitted search and fails back to chat', async () => {
    const query = 'look up threat actor gubbe'
    expect(await actorIntent(query, async () => 'Gubbe')).toEqual([{ name: 'gubbe' }])
    for (const result of ['NONE', 'APT29', '../admin', 'https://example.com', '..', '']) {
        expect(await actorIntent(query + ' ../admin https://example.com', async () => result)).toEqual([])
    }
    expect(await actorIntent(query, async () => { throw new Error('offline') })).toEqual([])
})
