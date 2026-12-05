import { expect, mock, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'

mock.module('next/navigation', () => ({ useRouter: () => ({ push() {}, replace() {} }) }))
const { default: BuildingPreview } = await import('../src/app/studio/buildingPreview')
const { default: StudioClient } = await import('../src/app/studio/studioClient')

test('renders a loading state rather than stale artwork before the catalog request', () => {
    const html = renderToStaticMarkup(<BuildingPreview />)
    expect(html).toContain('Clan Castle')
    expect(html).toContain('Loading preview')
    expect(html).not.toContain('clancastle-ruins-2.webp')
    expect(html).not.toContain('aria-label="Variant 2"')
    expect(html).not.toContain('aria-label="Artwork 2"')
    expect(html).not.toContain('3D model for this level is not available yet.')
    expect(html).not.toContain('Work in progress')
})

test('building pages hide the document editor while other Studio pages retain it', () => {
    const document = { id: 4, title: 'Buildings', body: '', revision: 1 }
    const buildings = renderToStaticMarkup(<StudioClient initialDocument={document} canEdit />)
    expect(buildings).not.toContain('Click to write text')
    expect(buildings).not.toContain('Timeline')
    expect(buildings).not.toContain('Saved')
    const other = renderToStaticMarkup(<StudioClient initialDocument={{ ...document, id: 2 }} canEdit />)
    expect(other).toContain('Click to write text')
    expect(other).toContain('Saved')
})
