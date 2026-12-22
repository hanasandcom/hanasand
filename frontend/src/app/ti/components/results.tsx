'use client'

import { TiSearchResponse } from '@/utils/ti/search'
import CatalogOnlyActorResult from './catalog-only-actor-result'
import EvidenceResults from './evidence-results'
import { searchView } from '@/utils/ti/relatedSearches'
import NoResults from './no-results'
import SearchLoading from './search-loading'

export default function Results({ result, error }: { result: TiSearchResponse; error: string }) {
    const view = searchView(result)
    if (error || view === 'unavailable') return <p role='alert'>{error || 'Threat intelligence search is temporarily unavailable.'}</p>
    if (view === 'limited') return <p role='status'>{result.summary || 'Search results are restricted.'}</p>
    if (view === 'empty') return <NoResults key={result.query} query={result.query} />
    if (view === 'loading') return <SearchLoading query={result.query} />
    const catalogIdentity = result.actorIdentity
    if (view === 'catalog' && catalogIdentity) {
        return <CatalogOnlyActorResult result={result} identity={catalogIdentity} />
    }
    return <EvidenceResults result={result} error={error} />
}
