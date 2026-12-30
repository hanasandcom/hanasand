import { expect, test } from 'bun:test'
import { publicActorIdentity } from '../../src/handlers/ti/publicActorIdentity.ts'

test('only a unique current group can publish catalog evidence', () => {
    const row = {
        canonicalName: 'Example', catalogId: 'mitre-attack-enterprise', externalId: 'G9999', status: 'current',
        associatedNames: ['Example alias'], tenantId: 'private', description: 'Profile',
        catalogEntries: [{ id: 'T1000', name: 'Example technique' }, { id: '../', name: 'bad' }],
        referenceSources: [{ name: 'bad', url: 'javascript:void(0)' }, { name: 'report', url: 'https://example.org/report' }],
    }
    const project = (...candidates: unknown[]) => publicActorIdentity({ candidates })
    expect(project(row)?.candidates[0]).toMatchObject({
        associatedNames: ['Example alias'], catalogEntries: [row.catalogEntries[0]], referenceSources: [row.referenceSources[1]],
    })
    expect(project(row)?.candidates[0]).not.toHaveProperty('tenantId')
    expect(project(row, row)?.candidates[0]).not.toHaveProperty('description')
    expect(project({ ...row, status: 'retired' })).toBeUndefined()
})
