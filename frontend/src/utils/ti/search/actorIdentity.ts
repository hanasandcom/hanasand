export interface TiActorIdentityMatch {
    catalogMatched: boolean
    ambiguous: boolean
    activityEvidenceAvailable: boolean
    candidates: TiActorIdentityCandidate[]
}

export interface TiActorIdentityCandidate {
    catalogId: string
    externalId: string
    canonicalName: string
    history?: OperationHistory
    description?: string
    catalogEntries?: Array<{ id: string; name: string; start?: string; end?: string }>
    associatedNames: string[]
    matchKinds: Array<'canonical' | 'associated'>
    status: 'current' | 'deprecated' | 'revoked' | 'retired'
    aptNumberDesignationPresent: boolean
    sourceUrl: string
    referenceSources?: Array<{ name: string; url?: string }>
    createdAt: string
    modifiedAt: string
    catalogVersion: string
    catalogModifiedAt: string
    captureId?: string
}

type Ranking = Array<{ name: string; count: number }>
export interface OperationHistory {
    count: number
    first: string
    last: string
    checkedAt: string
    comparison?: { basis?: 'rss'; through: string; recent: number; previous: number }
    located: number
    classified: number
    countries: Ranking
    sectors: Ranking
    months: Ranking
    lineage: string[]
}
