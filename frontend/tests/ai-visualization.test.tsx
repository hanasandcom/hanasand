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

const arrow = {
    type: 'path', commands: [['M', 0, 0], ['C', 2, 4, 5, 8, 9, 8], ['L', 7, 6], ['M', 9, 8], ['L', 6, 9]], stroke: '#4078aa',
}
const drawing = { type: 'drawing', width: 10, height: 10, elements: [arrow] }
const mesh = { type: 'mesh', vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]], faces: [[0, 1, 2]], color: '#117755' }
const cylinder = { type: 'cylinder', size: [1, 2, 1], position: [0, 0, 0], rotation: [90, 0, 0], color: '#aaaaaa' }

test('custom drawing and 3D panels replay in authored order, including repeats', () => {
    const scene = { type: 'scene3d', objects: [mesh, cylinder] }
    const html = render(JSON.parse(JSON.stringify({ version: 1, sections: [drawing, sections[0], scene, drawing] })))
    expect(html.match(/data-section="\w+"/g)).toEqual(['drawing', 'metrics', 'scene3d', 'drawing'].map(t => 'data-section="' + t + '"'))
    expect(html).toContain('M 0 0 C 2 4 5 8 9 8')
})

test('reject unsafe paths, excessive geometry and invalid face indices', () => {
    for (const section of [{ ...drawing, elements: [{ ...arrow, stroke: 'url(#x)' }] },
        { ...drawing, elements: [{ ...arrow, commands: [['M', 1, 1], ['X']] }] },
        { ...drawing, elements: Array(65).fill(arrow) },
        ...[[{ ...mesh, faces: [[0, 1, 3]] }], [{ ...cylinder, size: [0, 1, 1] }], Array(49).fill(cylinder)]
            .map(objects => ({ type: 'scene3d', objects }))]) {
        expect(render({ version: 1, sections: [section, section] })).toBe('')
    }
})
