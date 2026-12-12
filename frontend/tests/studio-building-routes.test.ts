import { expect, mock, test } from 'bun:test'
import { buildingPath } from '../src/utils/buildingPath'

test('every building has a unique readable Studio URL', () => {
    const paths = ['Townhouse', 'Lumbermill', 'Clan Castle', 'Farm'].map(buildingPath)
    expect(paths).toContain('/studio/buildings/townhouse')
    expect(paths).not.toContain('/studio/buildings/house')
    expect(new Set(paths).size).toBe(paths.length)
})

test('the former alliance keep URL redirects to the clan castle', async () => {
    mock.module('server-only', () => ({}))
    mock.module('../src/utils/studioBuildings.server', () => ({ loadStudioBuildingsServer: async () => [] }))
    mock.module('next/navigation', () => ({
        redirect: (path: string) => { throw new Error(`redirect:${path}`) },
        notFound: () => { throw new Error('not found') },
    }))
    mock.module('../src/app/studio/studioClient', () => ({ default: () => null }))
    mock.module('../src/app/studio/gameChatBubble', () => ({ default: () => null }))
    const { default: page } = await import('../src/app/studio/buildings/[building]/page')
    await expect(page({ params: Promise.resolve({ building: 'alliance-keep' }) }))
        .rejects.toThrow('redirect:/studio/buildings/clan-castle')
    await expect(page({ params: Promise.resolve({ building: 'clan-castle-village' }) }))
        .rejects.toThrow('redirect:/studio/buildings/clan-castle')
    await expect(page({ params: Promise.resolve({ building: 'unknown-building' }) }))
        .rejects.toThrow('not found')
})
