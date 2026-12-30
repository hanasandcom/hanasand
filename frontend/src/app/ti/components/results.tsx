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
    const identity = result.actorIdentity
    if (identity?.ambiguous && identity.candidates.length > 1) {
        return <section className='grid gap-3'>
            <h2 className='font-semibold'>Multiple groups use this name</h2>
            <p className='text-sm text-ui-muted'>Reports are kept separate. Choose a catalog record to see its sources.</p>
            {identity.candidates.map(group => <div key={group.catalogId + group.externalId} className='border-t border-ui-border py-3'>
                {group.sourceUrl ? <a className='underline' href={group.sourceUrl}>{group.canonicalName}</a> : group.canonicalName}
                <span className='ml-2 text-sm text-ui-muted'>{group.externalId}</span>
            </div>)}
        </section>
    }
    if (view === 'empty') return <NoResults key={result.query} query={result.query} />
    if (view === 'loading') return <SearchLoading query={result.query} />
    const catalogIdentity = result.actorIdentity
    if (view === 'catalog' && catalogIdentity) {
        return <CatalogOnlyActorResult result={result} identity={catalogIdentity} />
    }
    return <EvidenceResults result={result} error={error} />
}
