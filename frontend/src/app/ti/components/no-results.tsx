'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import type { Suggestion } from '@/utils/ti/relatedSearches'

export default function NoResults({ query }: { query: string }) {
    const [items, setItems] = useState<Suggestion[] | null>(null)
    useEffect(() => {
        const controller = new AbortController()
        const params = new URLSearchParams({ q: query, similar: '1' })
        fetch('/api/ti/search?' + params, { signal: controller.signal })
            .then(response => response.ok ? response.json() : [])
            .then(rows => { if (!controller.signal.aborted) setItems(Array.isArray(rows) ? rows : []) })
            .catch(() => { if (!controller.signal.aborted) setItems([]) })
        return () => controller.abort()
    }, [query])

    return <section className='grid gap-5 rounded-lg border border-ui-border bg-ui-panel p-5'>
        <div className='grid gap-2'>
            <h1 className='wrap-break-word text-xl font-semibold text-ui-text'>No results for “{query}”</h1>
            <p className='text-sm text-ui-muted'>Try another spelling, a company domain, or a CVE identifier.</p>
            {/^CVE-\d{4}-\d{4,}$/i.test(query) && <a className='text-sm underline underline-offset-4'
                href={'https://nvd.nist.gov/vuln/detail/' + query.toUpperCase()}>Check {query.toUpperCase()} on NVD ↗</a>}
        </div>
        <div aria-live='polite'>
            {!items ? <p className='text-sm text-ui-muted'>Finding other searches…</p> : items.length ? <>
                <h2 className='mb-3 text-sm font-semibold text-ui-text'>Other searches to try</h2>
                <div className='grid gap-3 sm:grid-cols-3'>
                    {items.map(item => <Link key={item.label}
                        className='grid min-w-0 content-start gap-1 rounded-lg border border-ui-border p-4 hover:bg-ui-raised'
                        href={item.cve ? 'https://nvd.nist.gov/vuln/detail/' + item.name : '/ti/' + encodeURIComponent(item.name)}
                        prefetch={false}>
                        <span className='text-xs text-ui-muted'>{item.label}</span>
                        <span className='wrap-break-word font-semibold text-ui-text'>{item.name}{item.cve && ' ↗'}</span>
                        {item.detail && <span className='text-xs text-ui-muted'>{item.detail} · NVD</span>}
                    </Link>)}
                </div>
            </> : null}
        </div>
    </section>
}
