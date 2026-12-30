import { expect, test } from 'bun:test'
import { browserTarget, pushBrowserRule, pushBrowserTarget } from '../../src/utils/browserTarget.ts'
import { parseMonitoringType } from '../../src/utils/automationInputValues.ts'

test('automated Sandbox runs accept public HTTPS roots only', () => {
    expect(parseMonitoringType('browser')).toBe('browser')
    expect(browserTarget('Example.org')).toBe('https://example.org/')
    expect(browserTarget('https://www.example.org/')).toBe('https://www.example.org/')
    for (const input of ['https://user:pass@example.org/', 'http://example.org', 'https://example.org/secret', 'example.org?key=x',
        'https://example.org/#token', 'localhost', 'localhost.local', 'internal.lan', '127.0.0.1', '[::1]', 'a.onion', 'a.b:1234', 1]) {
        expect(browserTarget(input)).toBe('')
        expect(() => pushBrowserRule(input)).toThrow()
    }
})

test('incident checks are opt-in and unrelated JSON rules cannot enable them', () => {
    expect(pushBrowserTarget({ path: 'example.org' })).toBe('')
    expect(pushBrowserTarget(pushBrowserRule('EXAMPLE.ORG'))).toBe('https://example.org/')
    expect(pushBrowserRule('')).toBeNull()
    expect(pushBrowserRule(undefined)).toBeNull()
})
