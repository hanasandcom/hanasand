import { expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { VisualizationCard } from '../src/components/ai/chat/visualizationCard'
import { chartScale, repeatsCardTitle } from '../src/components/ai/chat/visualization'

const items = [{ label: 'Mon', value: 12 }, { label: 'Tue', value: 18 }, { label: 'Wed', value: 15 }]
const sections = [
    { type: 'metrics', items: [{ label: 'Total', value: 45, tone: 'positive' }] },
    { type: 'bars', items }, { type: 'line', items },
    { type: 'steps', items: [{ label: 'Process', detail: 'Pack orders' }] },
    { type: 'table', items },
]
function render(data: Record<string, unknown>) {
    const artifact: AIArtifact = { kind: 'visualization', title: 'Orders', data }
    return renderToStaticMarkup(createElement(VisualizationCard, { artifact }))
}

test('all five sections survive message replay with accessible values and expandable details', () => {
    const html = render(JSON.parse(JSON.stringify({ version: 1, sections })))
    for (const section of sections) expect(html).toContain('data-section="' + section.type + '"')
    for (const text of ['45', 'aria-label="Tue 18"', '<summary', 'Pack orders', '<table']) expect(html).toContain(text)
})

test('invalid and oversized cards render nothing', () => {
    expect(render({ version: 2, sections })).toBe('')
    for (const bad of [[], Array(7).fill(sections[0]), [null], [{ type: 'html', items }],
        ...[Array(25).fill(items[0]), [{ label: 'No value' }], [{ label: 'x', value: Infinity }],
            [{ label: '<script>', value: 1 }], [{ ...items[0], url: 'https://example.org' }]]
            .map(items => [{ type: 'line', items }]),
        Array(3).fill({ type: 'bars', items: Array(22).fill(items[0]) })]) {
        expect(render({ version: 1, sections: bad })).toBe('')
    }
})

test('signed values share a zero baseline and flat data has finite coordinates', () => {
    const scale = (...values: number[]) => chartScale(values.map(value => ({ label: 'Test', value })))
    expect(scale(-10, 0, 30)).toEqual({ zero: 25, points: [0, 25, 100] })
    expect(scale(0)).toEqual({ zero: 0, points: [0] })
    expect(scale(-3, -3)).toEqual({ zero: 100, points: [0, 0] })
})

test('skip only the exact repeated title of a valid card', () => {
    const artifact: AIArtifact = { kind: 'visualization', title: 'Orders', data: { version: 1, sections } }
    expect(repeatsCardTitle('Orders', [artifact])).toBe(true)
    expect(repeatsCardTitle('Orders rose on Tuesday', [artifact])).toBe(false)
    expect(repeatsCardTitle('Orders', [{ ...artifact, data: {} }])).toBe(false)
})
