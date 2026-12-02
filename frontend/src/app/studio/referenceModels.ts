import manifest from '../../../public/buildings/reference-models.json'

export type ReviewedReferenceModel = {
    reference: string
    mesh: string
    triangles: number
    sha256: string
    sourceCommit: string
    review: string
    status: 'reviewed'
}

// A missing exact reference is unavailable. Never fall back to a different level.
export function modelForReference(reference: string, models: ReviewedReferenceModel[]) {
    return models.find(model => model.reference === reference && model.status === 'reviewed')
}

export function referenceKeyForArtwork(artwork: string | undefined) {
    return artwork?.split('/').pop()?.replace(/\.webp$/, '')
}

export const reviewedReferenceModels = manifest.models as ReviewedReferenceModel[]
