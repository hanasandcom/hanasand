import { test, expect } from 'bun:test'
import { areas, tools, currentTool, relatedTools } from '../src/utils/routes/toolCatalog'
import { commandRoutes } from '../src/components/header/siteSearch/commandRoutes'
import isPublicProductPath from '../src/utils/routes/isPublicProductPath'

test('each tool has a unique entry and working onward references', () => {
    expect(new Set(tools.map(item => item.slug)).size).toBe(tools.length)
    for (const area of areas) expect(tools.some(item => item.area === area)).toBe(true)
    for (const item of tools) {
        expect(currentTool(item.href)?.slug).toBe(item.slug)
        expect(relatedTools(item)).toHaveLength(item.next.length)
        expect(item.next).not.toContain(item.slug)
        expect(isPublicProductPath('/tools/' + item.slug)).toBe(true)
    }
})

test('search preserves restricted routes and never matches a partial segment', () => {
    const guest = commandRoutes([], false).map(route => route.href)
    expect(guest).toContain('/tools')
    expect(guest).toContain('/ai')
    expect(guest).not.toContain('/logs/search')
    expect(guest).not.toContain('/system/hosts')
    expect(currentTool('/sandbox/report/123')?.slug).toBe('sandbox')
    expect(currentTool('/sandboxed')).toBeUndefined()
    expect(isPublicProductPath('/toolshed')).toBe(false)
})

test('private tool labels describe an account requirement without telling signed-in users to sign in', () => {
    expect(tools.filter(item => item.access === 'Account required')).toHaveLength(12)
    expect(tools.some(item => item.access === 'Sign in')).toBe(false)
})
