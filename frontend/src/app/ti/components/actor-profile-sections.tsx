'use client'

import {ProfileLink} from '@/components/ti/ProfileLink'
import { campaignSignals } from '../campaigns'
import { unique } from '../pageModel'
import OperationClaims from './operation-claims'
import CatalogFacts from './catalog-facts'
import { actorBrief } from '@/utils/ti/actorBrief'
import type { TiSearchResponse } from '@/utils/ti/search'
import type { TiActorIntelligenceProfile } from '@/utils/ti/actorIntelligence'
import type { VictimObservation } from '@/utils/ti/actorProfile'
import ActorUpdateTimeline from './actor-update-timeline'

export default function ActorProfileSections({ result, actor, victims }: { result: TiSearchResponse; actor: TiActorIntelligenceProfile; victims: VictimObservation[] }) {
    const brief = actorBrief(result)
    const signals = campaignSignals(result)
    const facts = [
        { title: 'Target sectors', items: actor.targetSectors },
        { title: 'Reported victims', items: victims.map(item => item.victim) },
        { title: 'Malware and tools', items: actor.malwareTools },
        { title: 'Techniques', items: actor.techniqueCoverage.map(item =>
            item.attackId ? item.attackId + ' · ' + item.name : item.name) },
        { title: 'Relationships', items: (result.actorRelationships ?? []).map(link => [link.from, link.relation, link.to].join(' ')) },
    ].map(row => ({ ...row, items: unique(row.items).filter(value => value && value.length < 100 && !/unknown|not stated|not disclosed|^company #|^no .*found/i.test(value)) }))
        .filter(row => row.items.length)
    if (!brief && !signals.length && !facts.length && !actor.updateTimeline.length) return null
    return <section data-ti-actor-profile='true' className='grid min-w-0 gap-2 empty:hidden'>
        {signals.length > 0 && <div className='grid gap-2'>
            <h2 className='font-semibold'>Possible campaigns</h2>
            {signals.map(signal => <details key={signal.pattern} className='text-sm'>
                <summary className='cursor-pointer'>
                    {signal.pattern} · {signal.victims.length} organizations · {signal.start.slice(0,10)} – {signal.end.slice(0,10)}
                </summary>
                <p className='mt-1 text-ui-muted'>{signal.victims.join(', ')}</p>
            </details>)}
        </div>}
        {brief?.history && <OperationClaims history={brief.history} />}
        {brief && <CatalogFacts brief={brief} />}
        {facts.length > 0 && <dl className='divide-y divide-ui-border'>
            {facts.map(({title,items}) => <div key={title} className='grid items-baseline gap-2 py-3 sm:grid-cols-[10rem_1fr]'>
                <dt className='text-sm font-medium text-ui-muted'>{title}</dt>
                <dd className='flex flex-wrap gap-2 text-sm text-ui-text'>
                    {items.slice(0,6).map(item => <span key={item} className='rounded-md bg-ui-raised px-2 py-1'>{title==='Reported victims'?<ProfileLink value={item}/>:item}</span>)}
                    {items.length > 6 && <details className='basis-full'><summary className='cursor-pointer text-ui-primary'>Show {items.length-6} more</summary><ul>{items.slice(6).map(item => <li key={item}>{title==='Reported victims'?<ProfileLink value={item}/>:item}</li>)}</ul></details>}
                </dd>
            </div>)}
        </dl>}
        {actor.updateTimeline.length > 0 && <ActorUpdateTimeline timeline={actor.updateTimeline} />}
    </section>
}
