import { expect, test } from 'bun:test'
import { modelLabel } from '../src/app/dashboard/subscription/usageChart'

test('usage names distinguish hosted AI, generic requests and instant replies', () => {
    expect(['hanasand-inspur','hanasand','direct','Custom'].map(modelLabel))
        .toEqual(['Hanasand AI','Other AI requests','Instant replies','Custom'])
})
