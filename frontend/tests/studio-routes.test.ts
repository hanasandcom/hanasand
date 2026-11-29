import { expect, test } from 'bun:test'
import { studioPagePath } from '../src/utils/studio'

test('Studio uses readable routes and keeps duplicate titles distinct', () => {
    const pages = [
        { id: 1, title: 'Studio' },
        { id: 4, title: 'Buildings' },
        { id: 8, title: 'Buildings' },
        { id: 9, title: 'Bær & Boats' },
    ]
    expect(pages.map(page => studioPagePath(page, pages))).toEqual([
        '/studio', '/studio/buildings', '/studio/buildings-8', '/studio/baer-boats',
    ])
})
