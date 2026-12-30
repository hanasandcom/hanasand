import { test, expect } from 'bun:test'
import { campaignSignals, headlineParts } from '../src/app/ti/campaigns'
import type { TiSearchResponse } from '../src/utils/ti/search'

test('same actor, technique, place and time with distinct organizations', () => {
    const row = { date:'2026-05-03', victimName:'Aster', title:'Password spraying', countries:['NO'] }
    const input = { queryKind:'actor', recentActivity:[{...row,date:'2026-06-01',victimName:'Solo'},row,row,{...row,victimName:'Birch'},
        {...row,victimName:'Cedar',date:'2025-01-01'},
        {...row,victimName:'Oak',countries:['DK']}] } as TiSearchResponse
    expect(campaignSignals(input).map(s => s.victims)).toEqual([['Aster','Birch']])
    expect(campaignSignals({...input,queryKind:'free_text'})).toEqual([])
})
test('separates the publisher from a repeated RSS headline', () => {
    const title = 'Google News threat RSS: APT29 APT29 targets phones - News Today APT29 targets phones'
    expect(headlineParts(title,'apt29')).toEqual({ headline:'APT29 targets phones',publisher:'News Today' })
})
