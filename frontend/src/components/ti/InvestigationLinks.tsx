import { AskAboutResource } from '@/components/ai/AskAboutResource'
import Link from 'next/link'
import { investigationDomain, investigationTerm, reportDomain } from './investigation'

export function InvestigationLinks({ source, value }: { source: 'sandbox' | 'ti', value: string }) {
    const domain = source === 'sandbox' ? reportDomain(value) : investigationDomain(value)
    const term = source === 'sandbox' ? domain : investigationTerm(value)
    if (!term) return null
    const encoded = encodeURIComponent(term)
    const links = [
        ...(source === 'sandbox' ? [{ href: `/ti/${domain}`, label: 'Threat search' }]
            : domain ? [{ href: `/sandbox?domain=${domain}`, label: 'Open in sandbox' }] : []),
        { href: `/findings?q=${encoded}`, label: 'Related findings' },
        { href: `/watchlists?term=${encoded}#watchlist-editor`, label: 'Review watchlist' },
        { href: `/cases?investigate=${encoded}`, label: 'Draft case' },
        ...(domain ? [{ href: `/automation?setup=health&domain=${domain}`, label: 'Set up health check' }] : []),
    ]
    return <nav aria-label={`Investigate ${term}`} className='mt-3 flex flex-wrap gap-2'>
        <AskAboutResource question='Suggest verification steps for this investigation.' facts={{ source, indicator: term }} />
        {links.map(({ href, label }) => <Link key={href} href={href} prefetch={false} referrerPolicy='no-referrer'
            className='rounded-lg border border-ui-border bg-ui-panel px-3 py-2 text-sm font-medium text-ui-text hover:bg-ui-raised focus-visible:outline-2 focus-visible:outline-ui-primary'>
            {label}
        </Link>)}
    </nav>
}
