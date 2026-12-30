// Only public HTTPS roots are eligible for automatic provider submission.
// The browser worker also checks addresses at resolution and redirect time.
export function browserTarget(value: unknown): string {
    if (typeof value !== 'string') return ''
    const host = /^(?:https:\/\/)?([a-z\d.-]+)\/?$/i.exec(value.trim())?.[1]?.toLowerCase()
    if (!host || host.length > 253 || !/\.[a-z]{2,63}$/.test(host)) return ''
    if (/\.(localhost|local|internal|lan|home|onion|test|invalid|example)$/.test(host)) return ''
    if (!host.split('.').every(label => /^[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/.test(label))) return ''
    try { return new URL('https://' + host).href } catch { return '' }
}

export function pushBrowserTarget(rule: unknown) {
    return rule && typeof rule === 'object' && 'browserTarget' in rule ? browserTarget(rule.browserTarget) : ''
}

export function pushBrowserRule(value: unknown) {
    if (value === '' || value === undefined || value === null) return null
    const target = browserTarget(value)
    if (!target) throw new Error('Enter a public HTTPS homepage without paths, credentials or parameters.')
    return { browserTarget: target }
}
