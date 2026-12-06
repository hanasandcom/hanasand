import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import BuildingStats from '../src/app/studio/buildingStats'

test('renders structured upgrade costs with matching resource icons', () => {
    const html = renderToStaticMarkup(<BuildingStats level={10} stats={{ upgradeCostResources: { gold: 10000000, wood: 10000000, food: 5000000 } }} />)
    expect(html).toContain('10,000,000')
    expect(html).toContain('5,000,000')
    for (const resource of ['gold', 'wood', 'food']) expect(html).toContain(`aria-label="${resource}"`)
})

test('shows free or unavailable costs without inventing resources', () => {
    expect(renderToStaticMarkup(<BuildingStats level={1} stats={{ upgradeCostResources: {} }} />)).toContain('Free')
    expect(renderToStaticMarkup(<BuildingStats level={1} stats={undefined} />)).toContain('Unavailable')
})

test('shows alternative wall costs as a choice', () => {
    const html = renderToStaticMarkup(<BuildingStats level={1} stats={{ upgradeCostOptions: [{ wood: 12 }, { food: 12 }] }} />)
    expect(html).toContain('or')
    expect(html).toContain('aria-label="wood"')
    expect(html).toContain('aria-label="food"')
    expect((html.match(/>12 /g) ?? []).length).toBe(2)
})


test('ruined buildings show repair details without hitpoints', () => {
    const html = renderToStaticMarkup(<BuildingStats level={0} buildingType='town' stats={{ xpReward: 5000, upgradeCostResources: { wood: 100000, food: 100000, gold: 100000 }, upgradeTime: 'Instant' }} />)
    expect(html).toContain('Repair cost')
    expect(html).toContain('Repair time')
    expect(html).toContain('aria-label="gold"')
    expect(html).toContain('Instant')
    expect(html).toContain('5,000')
    expect(html).not.toContain('Hitpoints')
})
