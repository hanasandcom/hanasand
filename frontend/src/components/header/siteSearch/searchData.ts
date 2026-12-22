import type { SearchItem } from './types'

export function filterItems(items: SearchItem[], query: string) {
    if (!query) return items
    return items.filter(item => `${item.title} ${item.detail} ${item.href}`.toLowerCase().includes(query))
}

export function directThreatItem(query: string, actorResults: SearchItem[] = []): SearchItem | null {
    const value = query.trim()
    if (value.length < 2) return null
    const href = `/ti/${encodeURIComponent(value)}`
    const matchedActor = actorResults.find(item => item.href.toLowerCase() === href.toLowerCase())
    if (!matchedActor) return null
    return {
        ...matchedActor,
        detail: matchedActor.detail.startsWith('Threat actor profile')
            ? matchedActor.detail
            : `Threat actor profile · ${matchedActor.detail}`,
    }
}

export async function loadCases(signal: AbortSignal): Promise<SearchItem[]> {
    const response = await fetch('/api/cases', { cache: 'no-store', signal })
    if (!response.ok) throw new Error('Cases are temporarily unavailable.')
    const payload = await response.json()
    return arrayFrom(payload, ['cases', 'items', 'rows'])
        .map(caseItem)
        .filter(isSearchItem)
}

export async function loadActors(query: string, signal: AbortSignal, mode: 'actor' | 'intent' = 'actor'): Promise<SearchItem[]> {
    if (!query || query.length > 200) return []
    const response = await fetch('/api/ti/search?match=' + mode, {
        method: 'POST', cache: 'no-store', signal,
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query }),
    })
    if (!response.ok) return []
    return actorItems(await response.json()).slice(0, 8)
}

export function caseItem(value: unknown): SearchItem | null {
    if (!value || typeof value !== 'object') return null
    const row = value as Record<string, unknown>
    const id = stringValue(row.id) || stringValue(row.caseId)
    if (!id) return null
    const title = stringValue(row.title) || stringValue(row.company) || stringValue(row.organizationName) || id
    const detail = [stringValue(row.status), stringValue(row.organizationName), stringValue(row.summary)].filter(Boolean).join(' · ')
    const href = stringValue(row.casePath) || `/cases/${encodeURIComponent(id)}`
    return { id: `case:${id}`, title, detail, href }
}

export function actorItems(payload: unknown): SearchItem[] {
    const rows = arrayFrom(payload, ['actors', 'actorOverviews'])
    const fromRows = rows.map(actorItem).filter(isSearchItem)
    if (fromRows.length) return uniqueByHref(fromRows)
    if (!payload || typeof payload !== 'object' || stringValue((payload as Record<string, unknown>).status).toLowerCase() !== 'ready') return []
    const fallbackTitle = stringValue((payload as Record<string, unknown>).actor)
    if (!fallbackTitle) return []
    return [{ id: `actor:${fallbackTitle}`, title: fallbackTitle, detail: 'Threat actor profile', href: `/ti/${encodeURIComponent(fallbackTitle)}` }]
}

export function watchlistTerms(value: unknown): SearchItem[] {
    if (!value || typeof value !== 'object') return []
    const row = value as Record<string, unknown>
    const terms = Array.isArray(row.terms) ? row.terms : Array.isArray(row.items) ? row.items : []
    return terms.flatMap(term => {
        const item = term && typeof term === 'object' ? term as Record<string, unknown> : null
        const value = typeof term === 'string' ? term : stringValue(item?.value || item?.term)
        return value ? [{ id: `watch:${value}`, title: value, detail: 'Monitored entity', href: '/watchlists' }] : []
    })
}

export function watchlistItems(payload: unknown): SearchItem[] {
    return arrayFrom(payload, ['watchlists', 'items', 'rows']).flatMap(watchlistTerms).slice(0, 20)
}

export function authorizedWatchlistItems(token: boolean, items: SearchItem[]): SearchItem[] {
    return token ? items : []
}

function actorItem(value: unknown): SearchItem | null {
    if (!isRecord(value)) return null
    const title = stringValue(value.actor) || stringValue(value.name) || stringValue(value.title) || stringValue(value.query)
    if (!title) return null
    const detail = [stringValue(value.confidence), stringValue(value.latestSeenAt), stringValue(value.summary)].filter(Boolean).join(' · ')
    return {
        id: `actor:${title}`,
        title,
        detail: `Threat actor profile${detail ? ` · ${detail}` : ''}`,
        href: `/ti/${encodeURIComponent(title)}`,
    }
}

function arrayFrom(payload: unknown, keys: string[]): unknown[] {
    if (Array.isArray(payload)) return payload
    if (!isRecord(payload)) return []
    for (const key of keys) {
        if (Array.isArray(payload[key])) return payload[key]
    }
    return []
}

function stringValue(value: unknown) {
    return typeof value === 'string' ? value.trim() : ''
}

function uniqueByHref(items: SearchItem[]) {
    const seen = new Set<string>()
    return items.filter(item => {
        if (seen.has(item.href)) return false
        seen.add(item.href)
        return true
    })
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return Boolean(value && typeof value === 'object')
}

function isSearchItem(value: SearchItem | null): value is SearchItem {
    return Boolean(value)
}
