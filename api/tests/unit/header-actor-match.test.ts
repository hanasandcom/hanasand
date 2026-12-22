import { intelligenceIntent } from '../../src/handlers/ti/intelligenceIntent'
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

test('intelligence intent accepts only names copied from the submitted search and fails back to chat', async () => {
    const query = 'look up threat actor gubbe'
    expect(await intelligenceIntent(query, async () => 'Gubbe')).toBe('gubbe')
    expect(await intelligenceIntent('company AT&T', async () => 'AT&T')).toBe('AT&T')
    expect(await intelligenceIntent('lookup CVE-2024-3094', async () => 'CVE-2024-3094')).toBe('CVE-2024-3094')
    for (const result of ['NONE', 'APT29', '../admin', 'https://example.com', '..', '']) {
        expect(await intelligenceIntent(query + ' ../admin https://example.com', async () => result)).toBeNull()
    }
    expect(await intelligenceIntent(query, async () => { throw new Error('offline') })).toBeNull()
})
