import {Bell,ChevronRight,MapPin} from 'lucide-react'
import Link from 'next/link'
import type {TiSearchResponse} from '@/utils/ti/search'
import type {IncidentFeedItem} from '@/app/incidentFeed'
import {ExposureAction} from './ExposureAction'
import {ProfileLink} from './ProfileLink'
import {observationDate} from './relationships'
import {companyContext} from './companyContextData'

export function CompanyContext({result,claims}: {result: TiSearchResponse;claims: IncidentFeedItem[]}){
    const {actors,sectors,regions}=companyContext(result,claims)
    if(!actors.length&&!regions.length&&!sectors.length)return null
    return <section className='grid gap-2 border-b border-ui-border pb-3'>
        <strong className='font-medium'>{result.query}</strong>
        <div className='flex flex-wrap gap-2 text-xs text-ui-muted'>
            {sectors.map(s=><span key={s} className='rounded-md bg-ui-raised px-2 py-1'>{s}</span>)}
            {regions.map(r=><Link key={r} prefetch={false} className='flex items-center gap-1 hover:text-ui-text' href={'/activity?country='+encodeURIComponent(r)}><MapPin size={12}/>{r}</Link>)}
        </div>
        {!!actors.length && <p className='text-xs text-ui-muted'>Claiming actors · unverified name matches</p>}
        <ul className='ml-1 border-l border-ui-border'>
            {actors.map(actor=><li key={actor.name} className='relative pl-4 before:absolute before:left-0 before:top-5 before:w-4 before:border-t before:border-ui-border'>
                <details className='group/claim'>
                    <summary className='flex min-h-10 cursor-pointer list-none flex-wrap items-center gap-2 rounded-lg p-2 hover:bg-ui-raised'>
                        <ChevronRight size={14} className='group-open/claim:rotate-90'/>{actor.name}
                        <span className='ml-auto text-xs text-ui-muted'>{[...new Set([actor.first,actor.last])].filter(Boolean).join(' – ')}</span>
                        <span className='text-xs tabular-nums'>{actor.items.length}</span>
                    </summary>
                    <div className='grid gap-2 pl-7 text-xs text-ui-muted'>
                        {actor.items.map(item=><div key={item.id} className='flex items-center gap-2'>
                            <Link prefetch={false} className='hover:underline' href={'/activity?'+new URLSearchParams({company:result.query,actor:actor.name})}>
                                {[observationDate(item.claimTime)||'Undated claim',item.sourceName,item.country].filter(Boolean).join(' · ')}
                            </Link>
                            <ExposureAction company={result.query} kind='claim' actor={actor.name} date={observationDate(item.claimTime)}/>
                        </div>)}
                        <div className='flex items-center gap-3 text-ui-text'>
                            <ProfileLink value={actor.name}>Actor profile</ProfileLink>
                            <Link prefetch={false} aria-label={'Watch '+actor.name} href={'/watchlists?term='+encodeURIComponent(actor.name)+'#watchlist-editor'}><Bell size={14}/></Link>
                        </div>
                    </div>
                </details>
            </li>)}
        </ul>
    </section>
}
