import { expect, test } from 'bun:test'
import { contextualLoginPath } from '../src/app/dashboard/findings/searchParams'

test('case login return path preserves safe sandbox investigation context', () => {
    const path = contextualLoginPath('/cases', {
        investigate: 'example.com', source: 'sandbox', requests: '3', screenshots: '1', downloads: '0', org: 'org_acme',
        returnTo: 'https://attacker.example',
    }, ['investigate', 'source', 'requests', 'screenshots', 'downloads', 'org'])

    expect(path).toBe('/cases?investigate=example.com&source=sandbox&requests=3&screenshots=1&downloads=0&org=org_acme')
})

test('invalid organization, evidence counts and control characters do not enter a login return path', () => {
    const path = contextualLoginPath('/findings', {
        q: 'acme.test\r\nSet-Cookie: admin=1', org: 'org&redirect=https://attacker.example', alert: 'alert-1',
        panel: 'not-a-panel',
    }, ['q', 'org', 'alert', 'panel'])

    expect(path).toBe('/findings?alert=alert-1')
})

test('handoff context can be appended to an already composed same-site path', () => {
    const base = contextualLoginPath('/findings', { q: 'example.com' }, ['q'])
    expect(contextualLoginPath(base, { handoff: 'public-ti', intent: 'open_case', payload: '{"safe":true}' }, ['handoff', 'intent', 'payload']))
        .toBe('/findings?q=example.com&handoff=public-ti&intent=open_case&payload=%7B%22safe%22%3Atrue%7D')
})
