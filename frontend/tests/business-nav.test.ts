import { expect, test } from 'bun:test'
import { canViewBusinessReport } from '../src/utils/organizations/internalPageAccess.ts'

test('business navigation is limited to active internal administrators', () => {
    const org = { id: '3e735e7b-4d7f-444d-9806-231fa26cfcec', role: 'owner', lifecycleStatus: 'active' }
    expect(canViewBusinessReport([org])).toBe(true)
    expect(canViewBusinessReport([{ ...org, role: 'content' }])).toBe(false)
    expect(canViewBusinessReport([{ ...org, id: 'external' }])).toBe(false)
    expect(canViewBusinessReport([{ ...org, lifecycleStatus: 'disabled' }])).toBe(false)
})
