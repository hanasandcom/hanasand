'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { ArrowUpRight, Search } from 'lucide-react'
import { areas, tools } from '@/utils/routes/toolCatalog'

export default function Directory() {
    const params = useSearchParams()
    const area = areas.find(value => value === params.get('area'))
    const [query, setQuery] = useState('')
    const [publicOnly, setPublicOnly] = useState(false)
    const matches = tools.filter(item => (!area || item.area === area) && (!publicOnly || item.access === 'Public')
        && [item.title, item.description, item.slug, item.href, item.example].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
    return <>
        <div className='mt-8 flex flex-wrap items-center gap-4 border-b border-ui-border pb-5'>
            <label className='flex min-w-0 flex-auto items-center gap-2 rounded-lg border border-ui-border bg-ui-panel px-3 focus-within:border-ui-primary'>
                <Search aria-hidden size={17} />
                <input type='search' aria-label='Search tools' placeholder='Search tools or tasks' value={query}
                    onChange={event => setQuery(event.target.value)} className='h-11 min-w-0 flex-1 bg-transparent outline-none' />
            </label>
            <label className='flex items-center gap-2 text-sm'><input type='checkbox' checked={publicOnly}
                onChange={event => setPublicOnly(event.target.checked)} />Public only</label>
            <nav aria-label='Filter tools' className='flex gap-1 text-sm'>
                {['All', ...areas].map(name => <Link key={name} scroll={false}
                    aria-current={name === (area ?? 'All') ? 'page' : undefined}
                    href={name === 'All' ? '/tools' : '/tools?area=' + name}
                    className='rounded-lg px-3 py-2 hover:bg-ui-panel aria-current:bg-ui-raised aria-current:font-semibold'>{name}</Link>)}
            </nav>
        </div>
        <p role='status' className='mt-4 text-sm text-ui-muted'>{matches.length ? matches.length + ' results' : 'No matches. Try a wider search or clear the filters.'}</p>
        {areas.map(group => {
            const items = matches.filter(item => item.area === group)
            if (!items.length) return null
            return <section key={group} className='mt-8'>
                <h2 className='mb-3 text-2xl font-medium tracking-tight'>{group}</h2>
                <div className='grid gap-3 sm:grid-cols-2 lg:grid-cols-3'>
                    {items.map(item => <article key={item.slug} className='flex flex-col rounded-xl border border-ui-border bg-ui-panel p-5'>
                        <div className='flex items-start justify-between gap-2'>
                            <h3 className='font-semibold'><Link href={'/tools/' + item.slug} className='hover:underline'>{item.title}</Link></h3>
                            <span className='shrink-0 text-xs text-ui-muted'>{item.access}</span>
                        </div>
                        <p className='mb-5 mt-2 text-sm leading-6 text-ui-muted'>{item.description}</p>
                        <div className='mt-auto flex items-center justify-between text-sm'>
                            <Link href={'/tools/' + item.slug} className='hover:underline'>See example</Link>
                            <Link prefetch={false} href={item.href} aria-label={'Open ' + item.title} className='inline-flex items-center gap-1 font-semibold text-ui-primary hover:underline'>
                                Open <ArrowUpRight size={15} aria-hidden />
                            </Link>
                        </div>
                    </article>)}
                </div>
            </section>
        })}
    </>
}
