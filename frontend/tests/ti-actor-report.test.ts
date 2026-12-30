import { test, expect } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ActorPublications from '../src/app/ti/components/actor-publications'
import type { AnalystWorkItem } from '../src/app/ti/pageModel'

test('activity keeps all groups, with direct public links only', () => {
    const groups = Array.from({ length: 12 }, (_, i) => [{
        id: String(i), title: 'Publication ' + i, timestamp: '2025-01-10', source: 'Press',
        href: i === 0 ? 'https://example.org/article' : 'javascript:alert(1)',
    } as AnalystWorkItem])
    const html = renderToStaticMarkup(createElement(ActorPublications, { actor: 'Example', groups }))
    expect(html).toContain('Publication 11')
    expect(html).toContain('https://example.org/article')
    expect(html).not.toContain('javascript:')
    expect(html).not.toContain('since your last visit')
    expect(renderToStaticMarkup(createElement(ActorPublications, { actor: 'Example', groups: [] }))).toBe('')
})
