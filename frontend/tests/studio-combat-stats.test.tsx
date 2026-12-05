import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import BuildingStats, { WagonStats } from '../src/app/studio/buildingStats'

test('defenses show damage, splash and targets instead of production', () => {
    const html = renderToStaticMarkup(<BuildingStats level={1} buildingType='defense' stats={{ attackDamage: 14, attackStyle: 'splash', attackTargets: 'both' }} />)
    expect(html).toContain('Base damage / hit')
    expect(html).toContain('14')
    expect(html).toContain('Splash')
    expect(html).toContain('Air and ground')
    expect(html).not.toContain('Production')
})

test('wagon rewards use the game resource icons', () => {
    const html = renderToStaticMarkup(<dl><WagonStats trip={{ wood: 5000, wheat: 5000, gold: 2500, slots: 4, durationSeconds: 3600 }} /></dl>)
    for (const resource of ['wood', 'food', 'gold']) expect(html).toContain(`aria-label="${resource}"`)
    expect(html).toContain('5,000')
    expect(html).toContain('2,500')
})
