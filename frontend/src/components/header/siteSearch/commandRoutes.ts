import { generatedSearchRoutes } from '@/utils/routes/generatedSearchRoutes'
import { appPagePath, canonicalAppPath } from '@/utils/routes/appRoutes'
import protectedPaths from '@/utils/proxy/organizationProtectedPaths'
import { getDashboardNavigation, navigationLinks } from '@/utils/layout/dashboardNavigation'
import isPublicProductPath from '@/utils/routes/isPublicProductPath'

type Route = { label: string, href: string, titles?: string[] }
const aliases: Record<string, string[]> = {
    '/timeline': ['resume', 'resume work', 'continue on another device', 'cross-device', 'recent chats'],
    '/applications': ['applications', 'my apps', 'publish app', 'domains', 'rollback'],
    '/deployments': ['open deployments', 'deploy', 'release history'],
    '/infrastructure': ['infrastructure map', 'machine map'],
    '/subscription?view=analytics': ['usage analytics', 'usage by model', 'usage by platform'],
    '/tools': ['tools', 'products', 'directory', 'build run secure'],
    '/vms': ['vm', 'vms', 'virtual machines', 'virtuelle maskiner', 'virtuell maskin'],
    '/system/hosts': ['hosts', 'verter', 'servere'],
    '/mail': ['email', 'e-post', 'epost', 'innboks', 'inbox'],
    '/gallery': ['images', 'bilder', 'galleri'],
    '/dashboard': ['dashbord', 'oversikt'],
    '/organizations/settings': ['innstillinger'],
    '/': ['hjem'],
}

const gated = new Set(navigationLinks(getDashboardNavigation({
    id: '', hasVMs: true, canViewInternalPages: true, canManageOrganizations: true, canViewBusiness: true, hasHanasandOrganization: true,
})).map(link => link.href))
const flowOnly = new Set(['/logout', '/login/identity-callback'])
const publicPages = new Set(['/ai', '/ai/window', '/faq', '/sandbox', '/game/shop', '/signup'])

export function commandRoutes(links: Route[], authenticated: boolean, internal = false) {
    const permitted = new Map<string, string>()
    if (authenticated) {
        for (const { href, label } of links) {
            if (href.startsWith('/') && !href.startsWith('//') && !href.includes('\\')) permitted.set(href, label)
        }
    }
    if (authenticated) {
        permitted.set('/subscription?view=analytics', 'View usage analytics')
        permitted.set('/automation/health?setup=schedule', 'Schedule a reminder')
        permitted.set('/automation/health?setup=web', 'Check website uptime')
        permitted.set('/automation/health?setup=deploy', 'Watch deployment events')
        permitted.set('/automation/health?setup=logs', 'Watch error volume')
    }
    const routes = new Map<string, Route>()
    for (const route of generatedSearchRoutes) {
        const href = canonicalAppPath(route.href)
        if (flowOnly.has(href)) continue
        if (!permitted.has(href)) {
            if (href.startsWith('/studio') && !permitted.has('/studio')) continue
            if (href === '/vm' && !permitted.has('/vms')) continue
            if (gated.has(href) && !publicPages.has(href) && href !== '/s' && !isPublicProductPath(href)) continue
            if (!authenticated && !isPublicProductPath(href) && !publicPages.has(href)) continue
            if (!internal && protectedPaths.some(prefix => appPagePath(href).startsWith(prefix))) continue
        }
        const titles = [...(routes.get(href)?.titles || []), route.title, route.href]
        routes.set(href, { href, label: permitted.get(href) || route.title, titles })
    }
    for (const [href, label] of permitted) {
        if (!routes.has(href)) routes.set(href, { href, label })
    }
    return [...routes.values()]
}

export function matchCommand(routes: Route[], input: string, attached = false) {
    const query = input.trim().toLowerCase()
    if (attached || !query || query.includes('\n')) return []
    const results = routes.flatMap(route => {
        const path = route.href.toLowerCase()
        const titles = (route.titles || []).map(title => title.toLowerCase())
        const terms = [route.label.toLowerCase(), path, ...titles, ...(aliases[route.href] || [])]
        const score = path === query ? 7 : titles.includes(query) ? 6
            : path.slice(1) === query || aliases[route.href]?.includes(query) ? 5
                : terms.includes(query) ? 3 : terms.some(term => term.startsWith(query)) ? 2
                    : terms.some(term => term.includes(query)) ? 1 : 0
        return score ? [{ ...route, score }] : []
    }).sort((a, b) => b.score - a.score)
    return results.slice(0, 6)
}

export function defaultCommandIndex(matches: ReturnType<typeof matchCommand>) {
    return matches[0]?.score >= 3 && matches[0].score !== matches[1]?.score ? 0 : matches.length
}
