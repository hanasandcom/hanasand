import type { TiSearchResponse } from './search'

export function actorBrief(result: TiSearchResponse) {
    const identity = result.actorIdentity
    if (!identity || identity.ambiguous || identity.candidates.length !== 1) return
    const actor = identity.candidates[0]
    if (actor.status !== 'current') return
    const entries = actor.catalogEntries ?? []
    return {
        title: actor.canonicalName,
        history: actor.history,
        aliases: actor.associatedNames,
        referenceId: actor.catalogId === 'mitre-attack-enterprise' && /^G\d{4}$/.test(actor.externalId) ? actor.externalId : undefined,
        techniques: entries.filter(entry => entry.id.startsWith('T')),
        software: entries.filter(entry => entry.id.startsWith('S')),
        campaigns: entries.filter(entry => entry.id.startsWith('C')),
        version: actor.catalogVersion,
    }
}
