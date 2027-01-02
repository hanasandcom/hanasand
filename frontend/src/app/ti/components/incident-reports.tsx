import { PublicationNote, usePublicationNotes } from './publication-note'
import type { TiSearchResponse } from '@/utils/ti/search'
import { safePublicTiUrl } from '../publicResultUrls'
import { headlineParts } from '../campaigns'

export function incidentTimelines(result: TiSearchResponse) {
    if (result.queryKind !== 'actor' || result.actorIdentity?.ambiguous) return []
    const groups = new Map<string, typeof result.recentActivity>()
    const rows = [...result.recentActivity].sort((a,b) => Date.parse(b.date) - Date.parse(a.date))
    const latest = new Map<string, string>()
    for (const item of rows) {
        const source = result.sources?.find(source => item.sourceIds?.includes(source.id) && source.name)
        const url = safePublicTiUrl(item.url || source?.url)
        if (!url && (item.url || !source)) continue
        const row = { ...item, url }
        const name = row.victimName?.trim().toLowerCase()
        if (!name || /^(company #|unknown|redacted)|\*/.test(name) || !Number.isFinite(Date.parse(row.date))) continue
        let key = latest.get(name) ?? ''
        const first = groups.get(key)?.[0]
        if (!first || Date.parse(first.date) - Date.parse(row.date) > 30 * 86400000) {
            key = name + ':' + row.date
            latest.set(name, key)
            groups.set(key, [])
        }
        const group = groups.get(key)!
        if (!group.some(other => other.url === row.url && other.sourceIds?.[0] === row.sourceIds?.[0]
            && other.title === row.title && other.impact === row.impact)) group.push(row)
    }
    return [...groups].flatMap(([key, group]) => {
        const entries = group.map(row => {
            const text = [row.title, row.detail].join(' ')
            const denial = /\bno (?:data|files|records) (?:was|were|had been) (?:stolen|exfiltrated|taken)\b/i.test(text)
            const facts = [row.impact, ...row.affectedSectors ?? [], ...row.countries ?? []]
                .filter(value => value && !/^(unknown|undisclosed|not stated)$/i.test(value)).join(' · ')
            const theft = !denial && (/\b(?:Volume|Data): /.test(facts)
                || /\b(?:data|files) (?:was|were) stolen\b/i.test(text))
            const source = result.sources?.find(source => row.sourceIds?.includes(source.id))
            const host = row.url ? new URL(row.url).hostname : source?.name
            const headline = /has just published a new victim:/i.test(row.title) || row.title === row.victimName
                ? 'Listed ' + row.victimName : headlineParts(row.title, result.query).headline
            return { row, denial, theft, facts, headline, host }
        })
        const theft = entries.some(item => item.theft)
        const conflict = theft && entries.some(item => item.denial)
        if (entries.length < 2 && !entries[0].facts && !theft && !entries[0].denial) return []
        const question = conflict ? 'Were files taken?' : theft && !entries.some(item => item.facts.includes('Data: '))
            ? 'Which files were taken?' : ''
        return [{ key, name: group[0].victimName, entries, question, conflict }]
    })
}

export default function IncidentReports({ result }: { result: TiSearchResponse }) {
    const reports = incidentTimelines(result)
    const notes = usePublicationNotes(reports.flatMap(report => report.entries.map(entry => entry.row.url)))
    if (!reports.length) return null
    return <section className='grid gap-2 border-t border-ui-border pt-4'>
        <h2 className='font-semibold'>Incident reports</h2>
        {reports.map(({ key, name, entries, question, conflict }) =>
            <details key={key} className='rounded-lg border border-ui-border p-3 text-sm'>
                <summary className='cursor-pointer font-medium'>
                    {name} · {entries[0].row.date.slice(0,10)}{conflict && ' · Conflicting accounts'}
                </summary>
                <ol className='mt-2 divide-y divide-ui-border'>
                    {entries.map(({ row, facts, headline, host }, index) =>
                        <li key={index} className='grid gap-1 py-2'>
                            {row.url ? <a href={row.url} target='_blank' rel='noopener noreferrer'
                                className='text-ui-muted hover:underline'>
                                {row.date.slice(0,10)} · {host} ↗
                            </a> : <span className='text-ui-muted'>{row.date.slice(0,10)} · {host}</span>}
                            <span className='line-clamp-2'>{headline}</span>
                            {!facts && row.url && <PublicationNote url={row.url} note={notes[row.url]} />}
                            {facts && <span className='font-medium'>{facts}</span>}
                        </li>)}
                </ol>
                {question && <p className='mt-2 font-semibold'>{question}</p>}
            </details>)}
    </section>
}
