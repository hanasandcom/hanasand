export function firstSearchParam(value: string | string[] | undefined) {
    if (Array.isArray(value)) return value[0] || undefined
    return value
}

const simpleValues: Record<string, RegExp> = {
    org: /^[\p{L}\p{N}._:-]{1,128}$/u,
    organizationId: /^[\p{L}\p{N}._:-]{1,128}$/u,
    orgId: /^[\p{L}\p{N}._:-]{1,128}$/u,
    alert: /^[\p{L}\p{N}._:-]{1,160}$/u,
    source: /^sandbox$/,
    requests: /^(0|[1-9]\d{0,8})$/,
    screenshots: /^(0|[1-9]\d{0,8})$/,
    downloads: /^(0|[1-9]\d{0,8})$/,
    panel: /^(overview|watchlists|sources|delivery|actors|actions|alerts)$/,
    draft: /^(case)$/,
}

export function contextualLoginPath(
    path: string,
    params: Record<string, string | string[] | undefined> | undefined,
    allowed: string[],
) {
    const query = new URLSearchParams()
    for (const name of allowed) {
        const value = firstSearchParam(params?.[name])
        if (!value || value.length > (name === 'q' || name === 'investigate' ? 253 : 32000)
            || [...value].some(character => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127)) continue
        const rule = simpleValues[name]
        if (rule && !rule.test(value)) continue
        query.set(name, value)
    }
    return query.size ? `${path}${path.includes('?') ? '&' : '?'}${query}` : path
}
