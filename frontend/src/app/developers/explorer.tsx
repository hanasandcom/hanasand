'use client'

import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Search, Terminal, BookOpen, KeyRound, Bell, Braces, Radio } from 'lucide-react'
import CopyCodeButton from './copyCodeButton'
import { type Contract, type Endpoint, operations } from './reference'
import { additionalRoutes } from './publicRoutes'
import { example, languages, type Language } from './examples'
import { Fields } from './fields'

const views = [
    ['endpoints', 'API reference', BookOpen], ['api-access', 'API keys', KeyRound],
    ['security-monitoring', 'Event guide', Radio], ['clients', 'TypeScript', Braces], ['webhooks', 'Alert delivery', Bell],
] as const

function subscribe(update: () => void) {
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
}

function idFor(item: Endpoint) {
    return 'endpoints/' + item.method.toLowerCase() + item.path
}

export default function Explorer({ contract, base, guides }: { contract: Contract, base: string, guides: Record<string, ReactNode> }) {
    const hash = useSyncExternalStore(subscribe, () => window.location.hash.slice(1), () => '')
    const view = views.find(([name]) => hash === name)?.[0] ?? 'endpoints'
    const endpoints = [...operations(contract, base), ...additionalRoutes(base)]
    const [api, setApi] = useState('')
    const [query, setQuery] = useState('')
    const [language, setLanguage] = useState<Language>('cURL')
    const filtered = endpoints.filter(item => (!api || api === item.api)
        && [item.api, item.method, item.path, item.title, item.access].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
    useEffect(() => {
        if (!hash.startsWith('endpoints/')) return
        const link = document.querySelector('nav[aria-label="Endpoints"] [aria-current]')
        if (link && link.parentElement?.parentElement) {
            const nav = link.parentElement.parentElement
            const top = link.getBoundingClientRect().top - nav.getBoundingClientRect().top
            if (top < 0 || top + link.clientHeight > nav.clientHeight) nav.scrollTop += top
        }
    }, [hash])
    const selected = filtered.find(item => idFor(item) === hash) ?? filtered[0]
    const groups = [...new Set(endpoints.map(item => item.api))]
    function clear() {
        setQuery('')
        setApi('')
    }

    return (
        <>
            <div className='border-b border-ui-border'>
                <nav aria-label='Developer guides' className='mx-auto flex max-w-[1440px] flex-wrap gap-x-5 px-4 text-sm md:px-8'>
                    {views.map(([id, label, Icon]) => (
                        <a key={id} href={'#' + id} aria-current={view === id ? 'page' : undefined}
                            onClick={clear}
                            className='flex items-center gap-2 border-b-2 border-transparent py-3 text-ui-muted hover:text-ui-text aria-[current=page]:border-ui-primary aria-[current=page]:text-ui-text'>
                            <Icon aria-hidden className='size-4' />{label}
                        </a>
                    ))}
                </nav>
            </div>
            <div hidden={view !== 'endpoints'}>
                <section id='endpoints' aria-label='API reference' className='mx-auto grid max-w-[1440px] scroll-mt-32 gap-6 px-4 py-6 md:px-8 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-9'>
                    <aside className='min-w-0 space-y-3'>
                        <label className='flex items-center gap-2 rounded-lg border border-ui-border bg-ui-panel px-3'>
                            <Search aria-hidden className='size-4 shrink-0 text-ui-muted' />
                            <input type='search' aria-label='Search endpoints' placeholder='Search endpoints' value={query}
                                onChange={event => setQuery(event.target.value)} className='h-11 w-full min-w-0 bg-transparent text-sm' />
                        </label>
                        <select aria-label='Filter by API' value={api} onChange={event => setApi(event.target.value)}
                            className='h-11 w-full rounded-lg border border-ui-border bg-ui-panel px-3 text-sm'>
                            <option value=''>All APIs ({endpoints.length})</option>
                            {groups.map(group => <option key={group}>{group}</option>)}
                        </select>
                        <nav aria-label='Endpoints' className='max-h-48 overflow-y-auto overscroll-contain lg:max-h-[65vh]'>
                            {groups.map(group => {
                                const rows = filtered.filter(item => item.api === group)
                                if (!rows.length) return null
                                return (
                                    <div key={group} className='mb-3'>
                                        <h2 className='flex justify-between px-2 py-2 text-xs font-medium text-ui-muted'>{group}<span>{rows.length}</span></h2>
                                        {rows.map(item => (
                                            <a key={idFor(item)} href={'#' + idFor(item)} title={item.title}
                                                aria-current={selected === item ? 'page' : undefined}
                                                className='flex items-center gap-2 rounded-lg px-2 py-2.5 font-mono text-xs hover:bg-ui-panel aria-[current=page]:bg-ui-raised'>
                                                <Method value={item.method} /> <span className='wrap-anywhere'>{item.path}</span>
                                            </a>
                                        ))}
                                    </div>
                                )
                            })}
                        </nav>
                    </aside>
                    {selected ? (
                        <Operation key={idFor(selected)} item={selected} contract={contract} language={language} setLanguage={setLanguage} />
                    ) : (
                        <div role='status' className='py-8'>
                            <p>No matching endpoints.</p>
                            <button type='button' className='mt-2 underline' onClick={clear}>Clear filters</button>
                        </div>
                    )}
                </section>
            </div>
            {Object.entries(guides).map(([id, guide]) => <div key={id} hidden={view !== id}>{guide}</div>)}
        </>
    )
}

function Method({ value }: { value: string }) {
    return <span className={value === 'GET' ? 'w-10 shrink-0 font-semibold text-ui-success' : 'w-10 shrink-0 font-semibold text-ui-warning'}>{value}</span>
}

function Operation({ item, contract, language, setLanguage }: {
    item: Endpoint, contract: Contract, language: Language, setLanguage: (language: Language) => void
}) {
    const code = example(contract, item, language)
    const scope = item.method + ' ' + new URL(item.base + item.path).pathname
    const header = contract.components?.securitySchemes?.ApiKey?.name ?? 'X-API-Key'
    const responses = Object.entries(item.responses)
    const [status, setStatus] = useState(responses[0]?.[0])
    const response = item.responses[status]
    const schema = response?.content?.['application/json']?.schema
    return (
        <article aria-label={item.title} className='min-w-0'>
            <div className='flex items-center gap-3 text-xs font-medium text-ui-muted'>
                {item.api} <span aria-hidden>·</span> {item.access}
                <a href={'#' + idFor(item)} className='ml-auto underline underline-offset-4'>Permalink</a>
            </div>
            <h2 className='mt-2 text-2xl font-medium tracking-tight sm:text-3xl'>{item.title}</h2>
            <div className='my-5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ui-border bg-ui-panel p-3'>
                <code className='text-sm wrap-anywhere'><Method value={item.method} /> {item.base}{item.path}</code>
                <CopyCodeButton value={item.base + item.path} label='Copy URL' />
            </div>
            <div className='grid items-start gap-6 xl:grid-cols-2'>
                <div className='min-w-0 space-y-5 text-sm leading-6'>
                    {item.description && <p className='text-ui-muted'>{item.description}</p>}
                    {item.access !== 'Public' && (
                        <section>
                            <h3 className='font-semibold'>Authentication</h3>
                            {item.access.includes('API key') && <p className='text-ui-muted'>Send <code>{header}</code> with scope <code>{scope}</code>.</p>}
                            {item.access.toLowerCase().includes('session') && <p className='text-ui-muted'>Sessions use a bearer token and the <code>id</code> header.</p>}
                            {item.path !== '/mill' && <p className='text-ui-muted'>An event intake key alone cannot read intelligence.</p>}
                        </section>
                    )}
                    {!item.parameters.length && !item.body && <p className='text-ui-muted'>No request parameters.</p>}
                    {item.parameters.length > 0 && (
                        <section>
                            <h3 className='font-semibold'>Parameters</h3>
                            {item.parameters.map(param => (
                                <Fields key={param.name} contract={contract} schema={{
                                    properties: { [param.name ?? 'value']: { ...param.schema, description: [param.in, param.description].filter(Boolean).join(' · ') } },
                                    required: param.required && param.name ? [param.name] : [],
                                }} />
                            ))}
                        </section>
                    )}
                    {item.body && <section><h3 className='font-semibold'>JSON body</h3><Fields schema={item.body} contract={contract} /></section>}
                </div>
                <div className='min-w-0 space-y-5'>
                    <section className='overflow-hidden rounded-xl border border-ui-border bg-ui-panel'>
                        <div className='flex flex-wrap items-center justify-between gap-2 border-b border-ui-border px-3 py-2'>
                            <h3 className='flex items-center gap-2 text-sm font-medium'><Terminal className='size-4' />Request</h3>
                            <CopyCodeButton value={code} />
                        </div>
                        <div className='flex gap-4 px-4 pt-3 text-xs text-ui-muted'>
                            {languages.map(name => (
                                <button type='button' key={name} onClick={() => setLanguage(name)} aria-pressed={language === name}
                                    className='border-b-2 border-transparent pb-2 aria-pressed:border-ui-primary aria-pressed:text-ui-text'>{name}</button>
                            ))}
                        </div>
                        <pre className='overflow-x-auto p-4 text-xs leading-6 whitespace-pre-wrap wrap-anywhere'><code>{code}</code></pre>
                    </section>
                    {response && (
                        <section>
                            <h3 className='font-semibold'>Response</h3>
                            <div className='my-3 flex flex-wrap gap-2'>
                                {responses.map(([key]) => (
                                    <button key={key} type='button' aria-pressed={status === key} onClick={() => setStatus(key)}
                                        className='rounded-md border border-ui-border px-2 py-1.5 font-mono text-xs aria-pressed:border-ui-primary aria-pressed:bg-ui-raised'>{key}</button>
                                ))}
                            </div>
                            <p className='text-sm text-ui-muted'>{response.description}</p>
                            {schema && <Fields contract={contract} schema={schema} />}
                        </section>
                    )}
                </div>
            </div>
        </article>
    )
}
