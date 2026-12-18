import { expect, test } from 'bun:test'
import { getDashboardNavigation, navigationLinks } from '../src/utils/layout/dashboardNavigation'
import { commandRoutes, defaultCommandIndex, matchCommand } from '../src/components/header/siteSearch/commandRoutes'

const links = navigationLinks(getDashboardNavigation({ id: 'user', hasVMs: true }))
const routes = commandRoutes(links, true)
function destination(query: string, attached = false) {
    const matches = matchCommand(routes, query, attached)
    return matches[defaultCommandIndex(matches)]?.href || 'ask'
}

test('exact page aliases navigate without inference, including localized names', () => {
    for (const query of ['vms', ' VMS ', '/vms', 'virtuelle maskiner', 'virtual machines']) {
        expect(destination(query)).toBe('/vms')
    }
    expect(destination('innboks')).toBe('/mail')
    expect(destination('bilder')).toBe('/gallery')
})

test('partial searches offer results but instructions, ambiguous names and files default to AI', () => {
    expect(matchCommand(routes, 'virt').length).toBeGreaterThan(0)
    for (const query of ['start VM x', 'which VMs are running?', 'how do I find mail', 'overview', 'virt']) {
        expect(destination(query)).toBe('ask')
    }
    expect(destination('vms', true)).toBe('ask')
})

test('restricted aliases never introduce pages missing from permitted navigation', () => {
    expect(matchCommand(commandRoutes(links, false), 'vms')).toEqual([])
    expect(matchCommand(routes, 'verter')).toEqual([])
    expect(matchCommand(commandRoutes([], false), 'pricing')[0]?.href).toBe('/pricing')
})
