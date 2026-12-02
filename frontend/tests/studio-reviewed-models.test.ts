import { expect, test } from 'bun:test'
import { modelForReference, referenceKeyForArtwork, type ReviewedReferenceModel } from '../src/app/studio/referenceModels'

test('only the reviewed model for the exact reference is selected', () => {
    const reviewed: ReviewedReferenceModel = { reference: 'wall-1', mesh: 'wall.glb', triangles: 2, sha256: 'a'.repeat(64), sourceCommit: 'b'.repeat(40), review: 'Compared with level 1', status: 'reviewed' }
    const draft = { ...reviewed, reference: 'wall-2', status: 'draft' } as unknown as ReviewedReferenceModel
    expect(modelForReference('wall-1', [reviewed, draft])).toEqual(reviewed)
    expect(modelForReference('wall-2', [reviewed, draft])).toBeUndefined()
    expect(modelForReference('wall-3', [reviewed, draft])).toBeUndefined()
    expect(referenceKeyForArtwork('/buildings/reference-sprites/clancastle_demolished_2-0.webp')).toBe('clancastle_demolished_2-0')
    expect(referenceKeyForArtwork(undefined)).toBeUndefined()
    expect(modelForReference('clancastle_demolished-0', [{ ...reviewed, reference: 'clancastle_demolished_2-0' }])).toBeUndefined()
})
