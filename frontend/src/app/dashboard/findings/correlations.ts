import type { PortalAlert } from './types'

export function correlateFindings(rows: PortalAlert[]) {
    const groups = new Map<string, { actor: string, subject: string, ids: Set<string>, captures: Set<string> }>()
    for (const row of rows) {
        const actor = row.actor?.trim()
        const subject = row.company?.trim() || row.matchedTerm.value.trim()
        if (!actor || !subject) continue
        const key = JSON.stringify([row.organizationId || row.workflowContext?.organizationId, subject.toLowerCase(), actor.toLowerCase()])
        const group = groups.get(key) || { actor, subject, ids: new Set<string>(), captures: new Set<string>() }
        group.ids.add(row.id)
        for (const item of row.evidence || []) group.captures.add(item.provenance?.captureId || item.id)
        groups.set(key, group)
    }
    return Array.from(groups.values()).sort((a,b) => b.ids.size - a.ids.size || b.captures.size - a.captures.size)
}
