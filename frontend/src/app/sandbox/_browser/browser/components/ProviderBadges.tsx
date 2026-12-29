import { CircleHelp, LoaderCircle } from 'lucide-react'
import {useContext} from 'react'
import {ChecksContext} from '../PublicChecks'
import {publicHomepage} from '../recentActivity'
import Image from 'next/image'
import type { ProviderRunResult } from '../types/history'

export function ProviderBadges({ results,target }: { target?: string;results?: Record<string, ProviderRunResult> }) {
    const sites = useContext(ChecksContext)
    const site = target && sites ? publicHomepage(target,sites) : undefined
    return (
        <span className='inline-grid grid-cols-[4rem_2.75rem] items-center gap-1 whitespace-nowrap tabular-nums'>
            <ProviderBadge site={site} provider='virustotal' result={results?.virustotal} />
            <ProviderBadge site={site} provider='urlquery' result={results?.urlquery} />
        </span>
    )
}

export function ProviderBadge({ provider, result:personal, site }: {
    site?: ReturnType<typeof publicHomepage>
    provider: 'virustotal' | 'urlquery'
    result?: ProviderRunResult
}) {
    const fallback = !personal || personal.status === 'loading' || personal.label === '—' || (!personal.label && personal.status !== 'clean')
    const result = fallback ? site?.providerResults?.[provider] : personal
    const source = fallback && site ? ' · Public homepage check for '+site.host+' · '+(site.startedAt || site.day) : ''
    const name = provider === 'virustotal' ? 'VirusTotal' : 'urlquery'
    const rawText = (result?.label || '').replace(/\b(?:virustotal|VT|urlquery)\b:?/gi, '').replace(/\s*alerts?$/i, '').trim()
    const missing = !result || rawText === '—' || (!rawText && result.status !== 'clean')
    const text = rawText || '0'
    const clean = result?.status === 'clean'
    const pending = provider==='urlquery' && site?.pending
    const description = pending ? name + (missing ? ' check in progress' : ' refreshing · Previous alerts '+text) : missing ? name + ': No verified result available' : `${name}: ${text}${provider === 'urlquery' && /^\d+$/.test(text) ? ' alerts' : ''}${source}`

    return (
        <span role='img' title={description} aria-label={description} className={`inline-flex h-6 min-w-0 items-center gap-1 rounded-md border px-1 text-[11px] font-semibold ${missing ? 'border-ui-border text-ui-muted' : clean ? 'border-ui-success/35 bg-ui-success/10 text-ui-success' : 'border-ui-warning/40 bg-ui-warning/10 text-ui-warning'}`}>
            {pending && !missing ? <LoaderCircle className='size-4 shrink-0 motion-safe:animate-spin text-ui-muted' aria-hidden='true'/> : <Image src={`/logos/${provider}.${provider === 'virustotal' ? 'svg' : 'png'}`} alt='' width={16} height={16} unoptimized className='h-4 w-4 shrink-0 object-contain' />}
            <span className='truncate' aria-hidden='true'>{pending && missing ? <LoaderCircle className='size-3.5 motion-safe:animate-spin'/> : missing ? <CircleHelp className='size-3.5'/> : text}</span>
        </span>
    )
}
