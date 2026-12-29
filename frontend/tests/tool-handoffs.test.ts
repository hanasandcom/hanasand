import { expect, test } from 'bun:test'
import { checkLogsLink, containerLink, previewEndpoint, selectContainer, serviceLogsLink } from '../src/utils/toolHandoffs'

test('service names stay in one filter and cannot inject another query', () => {
    const name = 'api&hours=999#x'
    expect(serviceLogsLink(name)).toBe('/logs/search?service=api%26hours%3D999%23x&hours=1')
    expect(containerLink(name)).toBe('/system/containers?container=api%26hours%3D999%23x#system-container-details')
})

test('test handoffs share only an HTTP host', () => {
    expect(checkLogsLink('https://user:pass@example.com:8080/secret?token=test')).toBe('/logs/search?search=example.com&hours=24')
    expect(checkLogsLink('data:text/plain,abc')).toBeNull()
    expect(checkLogsLink('bad input')).toBeNull()
})

test('missing services never silently select an unrelated container', () => {
    const list = [{ name: 'web', id: '1' }, { name: 'api', id: '2' }]
    expect(selectContainer(list, '', null)).toBe(list[0])
    expect(selectContainer(list, '', 'api')).toBe(list[1])
    expect(selectContainer(list, '', 'missing')).toBeNull()
    expect(selectContainer(list, '1', 'api')).toBe(list[0])
})

test('only a single workspace DNS label can prefill a preview check', () => {
    expect(previewEndpoint('demo-123')).toBe('https://demo-123.hanasand.com/')
    for (const value of ['example.com', 'evil/', '-alias', 'demo@host', 'a'.repeat(64), undefined]) {
        expect(previewEndpoint(value)).toBe('')
    }
})
