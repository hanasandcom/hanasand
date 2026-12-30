'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowUpRight, BookOpen, ChevronDown, CircleHelp, Layers, Search, X } from 'lucide-react'
import { products, searchTopics } from './help/topics'
import TaskGuides from './help/taskGuides'

const areas = ['All', 'Essentials', 'Build', 'Run', 'Secure']
const shortcuts = [
    ['Service status', '/status'], ['Reset password', '/login'], ['Manage subscription', '/subscription'],
    ['API keys', '/developers#api-access'], ['Send events', '/developers#security-monitoring'],
    ['Email encryption', '/help/email-encryption'], ['Trust center', '/trust'],
]

const feedbackKey = 'hanasand-faq-feedback'
const legacySections: Record<string, string> = {
    basics: 'ti', monitoring: 'watchlists', alerts: 'findings', routing: 'delivery', trust: 'trust',
}

export default function Knowledge({ faq = false }: { faq?: boolean }) {
    const [feedback, setFeedback] = useState<Record<string, string>>({})
    const [query, setQuery] = useState('')
    const [product, setProduct] = useState('')
    const [area, setArea] = useState('All')

    useEffect(() => {
        const params = new URLSearchParams(window.location.search)
        const slug = params.get('product') || legacySections[window.location.hash.slice(1)] || ''
        try {
            setFeedback(JSON.parse(localStorage.getItem(feedbackKey) || '{}') ?? {})
        } catch { /* Storage is optional. */ }
        if (products.some(item => item.slug === slug)) setProduct(slug)
        const section = params.get('area') || ''
        if (areas.includes(section)) setArea(section)
        setQuery(params.get('q') ?? '')
    }, [])

    function reset() {
        setProduct('')
        setArea('All')
        setQuery('')
    }

    const matches = searchTopics(faq, query, product, area)
    const params = new URLSearchParams()
    if (product) params.set('product', product)
    if (area !== 'All') params.set('area', area)
    if (query) params.set('q', query)
    const other = (faq ? '/help' : '/faq') + (params.size ? '?' + params : '')
    const filtered = Boolean(query || product || area !== 'All')
    const navStyle = 'inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium text-ui-muted ' +
        'hover:text-ui-text aria-[current=page]:bg-ui-raised aria-[current=page]:text-ui-text'

    return (
        <main className='min-h-app-viewport bg-ui-canvas text-ui-text'>
            <div className='mx-auto max-w-6xl px-5 py-10 sm:px-8 md:py-16'>
                <header className='flex flex-wrap items-center justify-between gap-4'>
                    <h1 className='text-3xl font-medium tracking-tight sm:text-4xl'>
                        {faq ? 'Frequently asked questions' : 'Help center'}
                    </h1>
                    <nav aria-label='Help and FAQ' className='flex rounded-xl border border-ui-border p-1'>
                        <Link href={faq ? other : '/help'} prefetch={false} aria-current={!faq ? 'page' : undefined} className={navStyle}>
                            <BookOpen size={16} />Guides
                        </Link>
                        <Link href={faq ? '/faq' : other} prefetch={false} aria-current={faq ? 'page' : undefined} className={navStyle}>
                            <CircleHelp size={16} />FAQ
                        </Link>
                    </nav>
                </header>
                <div role='search' className='mt-7 grid gap-3 sm:grid-cols-[1fr_15rem]'>
                    <div
                        className='flex items-center gap-3 rounded-xl border border-ui-border bg-ui-panel px-4 focus-within:border-ui-primary'>
                        <Search aria-hidden className='size-5 shrink-0 text-ui-muted' />
                        <input aria-label='Search help' type='search' value={query} onChange={event => setQuery(event.target.value)}
                            placeholder='Search by product, task or error'
                            className='h-13 w-full min-w-0 bg-transparent text-base outline-none' />
                    </div>
                    <label className='flex items-center gap-2 rounded-xl border border-ui-border bg-ui-panel px-4'>
                        <Layers size={16} className='shrink-0 text-ui-muted' />
                        <select aria-label='Product' className='h-12 w-full bg-ui-panel text-sm' value={product}
                            onChange={event => { setProduct(event.target.value); setArea('All') }}>
                            <option value=''>All products</option>
                            {areas.slice(1).map(group => (
                                <optgroup key={group} label={group}>
                                    {products.filter(item => item.area === group).map(item => (
                                        <option key={item.slug} value={item.slug}>{item.title}</option>
                                    ))}
                                </optgroup>
                            ))}
                        </select>
                    </label>
                </div>
                <div className='mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-ui-border text-sm sm:gap-x-7'>
                    {areas.map(group => (
                        <button key={group} type='button' aria-pressed={area === group} onClick={() => { setArea(group); setProduct('') }}
                            className='min-h-11 border-b-2 border-transparent text-ui-muted hover:text-ui-text
                                aria-pressed:border-ui-primary aria-pressed:text-ui-text'>
                            {group}
                        </button>
                    ))}
                </div>
                <div className='mt-7 grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_14rem] lg:gap-16'>
                    <section aria-label={faq ? 'Answers' : 'Guides'} className='min-w-0'>
                        <div className='flex items-center justify-between text-sm text-ui-muted'>
                            <span role='status'>
                                {matches.length} {faq ? 'question' : 'guide'}{matches.length === 1 ? '' : 's'}
                            </span>
                            {filtered && <button type='button' className='inline-flex items-center gap-1 py-2 text-ui-text' onClick={reset}>
                                <X size={14} />Clear filters
                            </button>}
                        </div>
                        {!matches.length && (
                            <div className='py-9'>
                                <h2 className='text-xl font-medium'>No matches</h2>
                                <p className='mt-2 text-ui-muted'>Try a shorter search, like “API key” or “logs”.</p>
                                <Link href={other} prefetch={false} className='mt-3 inline-block underline'>
                                    Search {faq ? 'guides' : 'FAQ'} instead
                                </Link>
                            </div>
                        )}
                        {matches.map(row => (
                            <details className='group border-b border-ui-border' key={row.question}>
                                <summary
                                    className='flex min-h-16 cursor-pointer items-center gap-3 py-4 [&::-webkit-details-marker]:hidden'>
                                    <span className='grid flex-1 items-baseline gap-1 sm:grid-cols-[10rem_1fr] sm:gap-4'>
                                        <span className='text-sm text-ui-muted'>{row.product.title}</span>
                                        <span className='font-medium tracking-tight'>{faq ? row.question : row.guide}</span>
                                    </span>
                                    <ChevronDown aria-hidden className='size-4 shrink-0 text-ui-muted group-open:rotate-180' />
                                </summary>
                                <div className='max-w-3xl pb-6 text-sm leading-6 text-ui-muted sm:pl-44'>
                                    {faq ? <p>{row.answer}</p> : (
                                        <ol className='list-decimal space-y-2 pl-4'>
                                            {row.steps.map(step => <li key={step} className='pl-1'>{step}</li>)}
                                        </ol>
                                    )}
                                    <div className='mt-4 flex flex-wrap items-center gap-x-4 gap-y-2'>
                                        <Link href={row.product.href} prefetch={false}
                                            className='inline-flex items-center gap-1 font-medium text-ui-text hover:underline'>
                                            {row.product.title}<ArrowUpRight size={15} />
                                        </Link>
                                        {row.product.access !== 'Public' && <span className='text-xs'>{row.product.access} required</span>}
                                        {faq && <Link href={'/help?product=' + row.product.slug} prefetch={false} className='underline'>
                                            View guide
                                        </Link>}
                                    </div>
                                    {faq && (
                                        <div className='mt-3 flex items-center gap-2 text-xs'>
                                            Was this useful?
                                            {['Yes', 'No'].map(label => (
                                                <button key={label} type='button'
                                                    aria-pressed={feedback[row.question] === label.toLowerCase()}
                                                    className='rounded-md border border-ui-border px-3 py-1
                                                        aria-pressed:bg-ui-text aria-pressed:text-ui-canvas'
                                                    onClick={() => {
                                                        const next = { ...feedback, [row.question]: label.toLowerCase() }
                                                        setFeedback(next)
                                                        try {
                                                            localStorage.setItem(feedbackKey, JSON.stringify(next))
                                                        } catch { /* Session only. */ }
                                                    }}>
                                                    {label}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </details>
                        ))}
                        {!faq && !filtered && <div className='mt-10'>
                            <h2 className='mb-4 text-xl font-medium'>Across products</h2><TaskGuides />
                        </div>}
                    </section>
                    <aside className='lg:sticky lg:top-28'>
                        <h2 className='mb-3 font-medium'>Quick links</h2>
                        {shortcuts.map(([title, href]) => (
                            <Link key={href} href={href} prefetch={false}
                                className='flex min-h-10 items-center justify-between text-sm text-ui-muted hover:text-ui-text'>
                                {title}<ArrowUpRight size={14} />
                            </Link>
                        ))}
                        <div className='mt-5 border-t border-ui-border pt-5'>
                            <Link className='font-medium underline underline-offset-4' href='/support'>Contact support</Link>
                            <p className='mt-2 text-sm leading-6 text-ui-muted'>
                                Include the page, time and error message. Leave out passwords, tokens and private data.
                            </p>
                        </div>
                    </aside>
                </div>
            </div>
        </main>
    )
}
