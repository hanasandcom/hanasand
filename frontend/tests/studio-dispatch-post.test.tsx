import { expect, mock, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import {
    mergeGameBuildingStats,
    mergeStudioBuildings,
} from '../src/utils/studioBuildings'

mock.module('server-only', () => ({}))
const { WagonStats } = await import('../src/app/studio/buildingStats')

test('Studio merges the database entry, live wagon stats, and matching level-one art', () => {
    const entries = mergeStudioBuildings(
        [],
        [
            {
                id: 'dispatch-post',
                data: {
                    name: 'Dispatch Post',
                    mesh: 'dispatch-post.json',
                    triangles: 556,
                    levels: {
                        '1': {
                            artwork:
                '/buildings/dispatch-post-artwork/dispatch-post-level-1.png',
                        },
                    },
                },
            },
        ],
    )
    const trip = {
        durationSeconds: 3600,
        slots: 4,
        wood: 5000,
        wheat: 5000,
        gold: 2500,
    }
    const [post] = mergeGameBuildingStats(entries, [
        {
            id: 'dispatch-post',
            buildingType: 'town',
            unlockCastleLevel: 4,
            levels: {
                '1': { wagonTrip: trip, upgradeCost: '600000 wood, 600000 wheat' },
            },
        },
    ])
    expect(post.name).toBe('Dispatch Post')
    expect(post.unlockCastleLevel).toBe(4)
    expect(post.levels?.['1'].artwork).toBe(
        '/buildings/dispatch-post-artwork/dispatch-post-level-1.png',
    )
    expect(post.levels?.['1'].wagonTrip).toEqual(trip)
    const html = renderToStaticMarkup(<WagonStats trip={trip} />)
    expect(html).toContain('aria-label="wood"')
    expect(html).toContain('aria-label="food"')
    expect(html).toContain('aria-label="gold"')
    expect((html.match(/5,000/g) ?? []).length).toBe(2)
    expect(html).toContain('2,500')
    expect(html).toContain('4 slots')
    expect(html).toContain('1h 0m per trip')
})
