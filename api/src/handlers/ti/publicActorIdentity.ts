import { publicOperationHistory } from './publicOperationHistory.ts'
import { compact, httpUrl, iso, record, records, strings, text } from './publicTiProjections.ts'

function referenceUrl(value: unknown) {
    const url = httpUrl(value)
    if (!url) return
    const parsed = new URL(url)
    if (parsed.username || parsed.password || !parsed.hostname.includes('.') ||
        /(?:^|\.)(?:internal|localhost|local|test)$|^[\d.]+$/i.test(parsed.hostname)) return
    return parsed.origin + parsed.pathname
}

function catalogEntries(value: unknown) {
    return records(value).flatMap(item => {
        const id = text(item.id)
        const name = text(item.name)?.trim()
        if (!id || !name || !/^(?:T\d{4}(?:\.\d{3})?|[SC]\d{4})$/.test(id)) return []
        return [{ id, name: name.slice(0, 140), ...(iso(item.start) ? { start: iso(item.start) } : {}),
            ...(iso(item.end) ? { end: iso(item.end) } : {}) }]
    }).slice(0, 500)
}

// Only publish current public catalog records. Storage IDs, raw captures and tenant fields stay private.
export function publicActorIdentity(value: unknown) {
    const identity = record(value)
    const rows = records(identity.candidates)
    if (!rows.length) return
    const ambiguous = identity.ambiguous === true || rows.length !== 1
    const candidates = rows.flatMap(row => {
        const catalogId = text(row.catalogId)
        const externalId = text(row.externalId)
        const canonicalName = text(row.canonicalName)
        if (!canonicalName || !externalId || row.status !== 'current') return []
        const mitre = catalogId === 'mitre-attack-enterprise' && /^G\d{4}$/.test(externalId)
        if (!mitre && catalogId !== 'ransomware-live-current-operations') return []
        const associatedNames = strings(row.associatedNames).filter(name => name.length <= 100).slice(0, 100)
        return [compact({
            history: ambiguous ? undefined : publicOperationHistory(row),
            catalogId, externalId, canonicalName, status: 'current', associatedNames,
            matchKinds: strings(row.matchKinds).filter(kind => kind === 'canonical' || kind === 'associated'),
            aptNumberDesignationPresent: row.aptNumberDesignationPresent === true,
            createdAt: iso(row.createdAt), modifiedAt: iso(row.modifiedAt),
            catalogVersion: text(row.catalogVersion), catalogModifiedAt: iso(row.catalogModifiedAt),
            sourceUrl: mitre ? 'https://attack.mitre.org/groups/' + externalId + '/' : referenceUrl(row.sourceUrl),
            description: mitre && !ambiguous ? text(row.description)?.slice(0, 12000) : undefined,
            catalogEntries: mitre && !ambiguous ? catalogEntries(row.catalogEntries) : undefined,
            referenceSources: mitre && !ambiguous ? records(row.referenceSources).flatMap(ref => {
                const name = text(ref.name)
                const url = referenceUrl(ref.url)
                return name && url ? [{ name: name.slice(0, 500), url }] : []
            }).slice(0, 100) : undefined,
        })]
    })
    if (candidates.length === 0) return
    return { candidates, catalogMatched: true, ambiguous, activityEvidenceAvailable: identity.activityEvidenceAvailable === true }
}
