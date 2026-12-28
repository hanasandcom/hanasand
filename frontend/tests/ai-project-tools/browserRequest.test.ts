import { expect, test } from 'bun:test'
import { browserRequest } from '../../src/components/ai/workbench/browserRequest'

test('site shortcuts and public URLs open directly', () => {
    expect(browserRequest('open vg')?.url).toBe('https://www.vg.no/')
    expect(browserRequest('Please open VG!')?.url).toBe('https://www.vg.no/')
    expect(browserRequest('visit example.com/news')?.url).toBe('https://example.com/news')
})

test('unfamiliar public names go to web search', () => {
    expect(browserRequest('open Example News')?.url).toBe('https://duckduckgo.com/?q=Example%20News')
})

test('local requests stay out of public searches', () => {
    for (const target of ['my terminal', 'settings', 'VM test', 'secret', 'it', 'foo and run ls', 'name@example.org']) {
        expect(browserRequest('open ' + target)).toBeNull()
    }
    expect(browserRequest('open demo', [{ name: 'demo', fullName: 'alice/demo' }])).toBeNull()
})
