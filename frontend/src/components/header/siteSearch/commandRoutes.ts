import { generatedSearchRoutes } from '@/utils/routes/generatedSearchRoutes'
import { canonicalAppPath } from '@/utils/routes/appRoutes'
import { suggestionRoutes } from '@/utils/routes/publicRoutes'

type Route = { label: string, href: string }
const aliases: Record<string, string[]> = {
    '/vms': ['vm', 'vms', 'virtual machines', 'virtuelle maskiner', 'virtuell maskin'],
    '/system/hosts': ['hosts', 'verter', 'servere'],
    '/mail': ['email', 'e-post', 'epost', 'innboks', 'inbox'],
    '/gallery': ['images', 'bilder', 'galleri'],
    '/dashboard': ['dashbord', 'oversikt'],
    '/organizations/settings': ['innstillinger'],
    '/': ['hjem'],
}

export function commandRoutes(links: Route[], authenticated: boolean) {
    const permitted = new Map<string, string>()
    if (authenticated) {
        permitted.set('/dashboard', 'Dashboard')
        for (const { href, label } of links) {
            if (/^\/(?![/\\])/.test(href)) permitted.set(href, label)
        }
    }
    const routes = new Map<string, Route>()
    for (const route of generatedSearchRoutes) {
        const href = canonicalAppPath(route.href)
        if (suggestionRoutes.includes(href) || permitted.has(href)) routes.set(href, { href, label: permitted.get(href) || route.title })
    }
    for (const [href, label] of permitted) routes.set(href, { href, label })
    return [...routes.values()]
}

export function matchCommand(routes: Route[], input: string, attached = false) {
    const query = input.trim().toLowerCase().replace(/^\//, '')
    if (attached || !query || query.length > 60 || /[?\n]/.test(query)) return []
    const results = routes.flatMap(route => {
        const path = route.href.slice(1).toLowerCase()
        const terms = [route.label.toLowerCase(), path, ...(aliases[route.href] || [])]
        const score = path === query || aliases[route.href]?.includes(query) ? 4
            : terms.includes(query) ? 3 : terms.some(term => term.startsWith(query)) ? 2
                : terms.some(term => term.includes(query)) ? 1 : 0
        return score ? [{ ...route, score }] : []
    }).sort((a, b) => b.score - a.score)
    return results.slice(0, 6)
}

export function defaultCommandIndex(matches: ReturnType<typeof matchCommand>) {
    return matches[0]?.score >= 3 && matches[0].score !== matches[1]?.score ? 0 : matches.length
}
