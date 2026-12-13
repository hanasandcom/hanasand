export type BrowserTaskAction = { type: 'scroll'; deltaY: number }

export function normalizeBrowserTaskActions(value: unknown): { actions: BrowserTaskAction[] } | { error: string } {
    if (value === undefined) return { actions: [] }
    if (!Array.isArray(value) || value.length > 5) {
        return { error: 'Actions must be an array of up to five read-only scroll steps.' }
    }
    const actions: BrowserTaskAction[] = []
    for (const item of value) {
        if (!item || typeof item !== 'object' || (item as { type?: unknown }).type !== 'scroll') {
            return { error: 'Only read-only scroll actions are supported.' }
        }
        const deltaY = (item as { deltaY?: unknown }).deltaY
        if (typeof deltaY !== 'number' || !Number.isFinite(deltaY) || deltaY === 0) {
            return { error: 'Scroll actions require a non-zero numeric deltaY.' }
        }
        actions.push({ type: 'scroll', deltaY: Math.max(-1200, Math.min(1200, Math.round(deltaY))) })
    }
    return { actions }
}
