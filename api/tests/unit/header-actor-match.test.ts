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
