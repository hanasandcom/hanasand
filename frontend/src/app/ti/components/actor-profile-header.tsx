'use client'

import { citationNames, formatDate } from '../pageClientShared'
import { actorBrief } from '@/utils/ti/actorBrief'
import { usefulActorSummary } from '@/utils/ti/actorSummary'
import { TiSearchResponse } from '@/utils/ti/search'
import { type TiActorIntelligenceProfile } from '@/utils/ti/actorIntelligence'
import ActorDescription from './actor-description'
import { safePublicTiUrl } from '../publicResultUrls'

export default function ActorProfileHeader({ result, title, actor, aliases, summary, references,
    actorQuery = true, activeCitation, onCitationClick }: {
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
    const lead = description.replaceAll('§', ' ').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/\bis threat group that has been attributed to\b/g, 'has been attributed to')
        .replace(/\s*\(Citation:\s*([^)]+)\)/g, (_, name: string) => '§' + citations.indexOf(name.trim()) + '§')
        .replace(/\s+/g, ' ').trim().split(/(?<=[.!?§])\s+(?=[A-Z])/).slice(0, 2)
    return <section data-ti-actor-info='true' className='grid min-w-0 gap-3 [overflow-wrap:anywhere]'>
        <div className='flex flex-wrap items-baseline gap-x-3 gap-y-1'>
            <h1 className='text-3xl font-semibold tracking-tight text-ui-text'>{headline}</h1>
            {actorQuery && brief?.referenceId && <a className='text-xs text-ui-muted hover:underline'
                href={'https://attack.mitre.org/groups/' + brief.referenceId + '/'}>MITRE ATT&amp;CK · {brief.referenceId} ↗</a>}
        </div>
        {description && <p className='text-sm leading-6 text-ui-text'>
            {lead.join(' ').split(/§(-?\d+)§/).map((text, index) => {
                if (index % 2 === 0) return text
                const name = citations[Number(text)]
                const url = safePublicTiUrl(references?.find(ref => ref.name === name)?.url)
                if (!url) return null
                return <a key={index} href={url} title={name} aria-label={name}
                    className='ml-1 align-super text-[10px] text-ui-muted underline'>{Number(text) + 1}</a>
            })}
        </p>}
        {facts.length > 0 && <dl className='flex flex-wrap gap-x-5 gap-y-1 text-xs'>
            {facts.map(fact => <div key={fact.label} className='flex gap-2'>
                <dt className='text-ui-muted'>{fact.label}</dt><dd>{fact.value}</dd>
            </div>)}
        </dl>}
        {(names.length > 0 || description) && <details className='text-sm text-ui-muted'>
            <summary className='cursor-pointer hover:text-ui-text'>
                {description ? 'Background' : 'Aliases'}{description && names.length > 0 ? ' and aliases' : ''}
            </summary>
            {names.length > 0 && <p className='mt-2'>{names.join(' · ')}</p>}
            {description && <ActorDescription description={description} citations={citations}
                activeCitation={activeCitation ?? null} onCitationClick={onCitationClick ?? (() => undefined)} />}
        </details>}
    </section>
}
