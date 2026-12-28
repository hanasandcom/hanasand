import { expect, test } from 'bun:test'
import { browserRequest, navigationContext } from '../../src/components/ai/workbench/browserRequest'

test('site shortcuts and public URLs open directly', () => {
    expect(browserRequest('open vg')?.url).toBe('https://www.vg.no/')
    expect(browserRequest('Please open VG!')?.url).toBe('https://www.vg.no/')
    expect(browserRequest('visit example.com/news')?.url).toBe('https://example.com/news')
})

test('unfamiliar public names go to web search', () => {
    const route = browserRequest('open Example News')
    expect(route).toEqual({ query: 'Example News' })
    const context = navigationContext(route!)
    expect(context).toContain('search_web')
    expect(context).toContain('Example News')
    expect(context).toContain('browser_task')
    expect(context).not.toContain('http_request')
})

test('local requests stay out of public searches', () => {
    for (const target of ['my terminal', 'settings', 'VM test', 'secret', 'it', 'foo and run ls', 'name@example.org']) {
        expect(browserRequest('open ' + target)).toBeNull()
    }
    expect(browserRequest('open demo', [{ name: 'demo', fullName: 'alice/demo' }])).toBeNull()
})

test('browse and parallel site requests still go through the model', () => {
    expect(browserRequest('browse vg')?.url).toBe('https://www.vg.no/')
    const route = browserRequest('open vg and nrk in separate tabs')
    expect(navigationContext(route!)).toContain('["https://www.vg.no/","https://www.nrk.no/"]')
    expect(browserRequest('open vg and my terminal')).toBeNull()
})
