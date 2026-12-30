'use client'

import { citationNames, formatDate } from '../pageClientShared'
import { actorBrief } from '@/utils/ti/actorBrief'
import { usefulActorSummary } from '@/utils/ti/actorSummary'
import { TiSearchResponse } from '@/utils/ti/search'
import { type TiActorIntelligenceProfile } from '@/utils/ti/actorIntelligence'
import ActorDescription from './actor-description'
import EvidenceMetric from './evidence-metric'

export default function ActorProfileHeader({ result, title, actor, aliases, summary, actorQuery = true, activeCitation, onCitationClick }: {
    result: TiSearchResponse
    title: string
    actor: TiActorIntelligenceProfile
    aliases: string[]
    summary?: string
    references?: Array<{ name: string; url?: string }>
    actorQuery?: boolean
    activeCitation?: number | null
    onCitationClick?: (number: number) => void
}) {
    const brief = actorBrief(result)
    const catalogDescription = brief && result.actorIdentity?.candidates[0].description
    const overview = usefulActorSummary(catalogDescription) || usefulActorSummary(summary) || ''
    const description = /RSS\b|Google News|is a tracked threat actor|captured source record/i.test(overview) ? '' : overview
    const headline = brief?.title || title
    const names = [...new Set([...(brief?.aliases ?? []), ...aliases])]
        .filter(name => name.toLowerCase() !== headline.toLowerCase() && name.length <= 80)
    const facts = [
        actor.motivation.length ? { label: 'Objective', value: actor.motivation.slice(0, 2).join(', ') } : null,
        Number.isFinite(Date.parse(actor.lastSeen)) ? { label: 'Latest report', value: formatDate(actor.lastSeen) } : null,
    ].filter((fact): fact is { label: string; value: string } => Boolean(fact))
    const citations = citationNames(description)
    return <section data-ti-actor-info='true' className='grid gap-4'>
        <div>
            <div className='flex flex-wrap items-center gap-3'>
                <h1 className='text-3xl font-semibold tracking-tight text-ui-text'>{headline}</h1>
                {actorQuery && brief?.referenceId && <a className='shrink-0 text-xs text-ui-primary underline'
                    href={'https://attack.mitre.org/groups/' + brief.referenceId + '/'}>MITRE ATT&amp;CK · {brief.referenceId}</a>}
            </div>
            {names.length > 0 && <p className='mt-2 text-sm text-ui-muted'>{names.join(' · ')}</p>}
            {description && <ActorDescription description={description} citations={citations} activeCitation={activeCitation ?? null} onCitationClick={onCitationClick ?? (() => undefined)} />}
        </div>
        {facts.length ? <div className='grid gap-3 sm:grid-cols-2'>
            {facts.map(fact => <EvidenceMetric key={fact.label} label={fact.label} value={fact.value} />)}
        </div> : null}
    </section>
}
