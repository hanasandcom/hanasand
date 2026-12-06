import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import BuildingStats, { WagonStats } from '../src/app/studio/buildingStats'

test('defenses show damage, splash and targets instead of production', () => {
    const html = renderToStaticMarkup(<BuildingStats level={1} buildingType='defense' stats={{ attackDamage: 14, attackRange: 10, attackCooldownSeconds: 1.5, splashRadius: 4.5, attackStyle: 'splash', attackTargets: 'both' }} />)
    expect(html).toContain('Base damage / hit')
    expect(html).toContain('14')
    expect(html).toContain('Splash')
    expect(html).toContain('Air and ground')
    expect(html).toContain('Attack range')
    expect(html).toContain('10 m')
    expect(html).toContain('Attack cooldown')
    expect(html).toContain('1.5 s')
    expect(html).toContain('Splash radius')
    expect(html).toContain('4.5 m')
    expect(html).not.toContain('Production')
})

test('wagon rewards use the game resource icons', () => {
    const html = renderToStaticMarkup(<dl><WagonStats trip={{ wood: 5000, wheat: 5000, gold: 2500, slots: 4, durationSeconds: 3600 }} /></dl>)
    for (const resource of ['wood', 'food', 'gold']) expect(html).toContain(`aria-label="${resource}"`)
    expect(html).toContain('5,000')
    expect(html).toContain('2,500')
})

test('non-attacking walls do not display attack timing', () => {
    const html = renderToStaticMarkup(<BuildingStats level={1} buildingType='defense' stats={{ attackStyle: 'none', attackTargets: 'none' }} />)
    expect(html).not.toContain('Attack range')
    expect(html).not.toContain('Attack cooldown')
    expect(html).not.toContain('Splash radius')
})

test('town buildings do not display a production field', () => {
    const html = renderToStaticMarkup(<BuildingStats level={1} buildingType='town' stats={{ hitpoints: 450 }} />)
    expect(html).not.toContain('Production')
    expect(html).not.toContain('Capacity')
})

test('building levels show their XP reward', () => {
    const html = renderToStaticMarkup(<BuildingStats level={10} buildingType='town' stats={{ xpReward: 6000 }} />)
    expect(html).toContain('>XP</dt>')
    expect(html).toContain('aria-label="experience"')
    expect(html).toContain('6,000')
})
