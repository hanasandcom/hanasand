import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Loader2, Search, Sparkles } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useCommandRoutes } from './CommandSearch'
import { matchCommand } from './commandRoutes'
import { filterItems } from './searchData'
import { useSearchData } from './useSearchData'
import ResultGroup from './ResultGroup'
import type { SearchGroup } from './types'

type Props = {
    token: boolean
    query: string
    setQuery: (value: string) => void
    ask: () => void
    close: () => void
    children: ReactNode
}

export default function SearchField({ token, query, setQuery, ask, close, children }: Props) {
    const router = useRouter()
    const [index, select] = useState<number | null>(null)
    const [submitted, setSubmitted] = useState(false)
    const handled = useRef(false)
    const term = query.trim().toLowerCase()
    const routes = useCommandRoutes()
    const { cases, actors, savedSearches, watchTerms, loading, casesLoading } = useSearchData(true, token, term)
    const pages = (term ? matchCommand(routes, term) : routes).map(({ href, label }) => ({
        id: 'page:' + href, title: label, href, detail: 'Page · ' + href,
    }))
    const profiles = actors
    const tickets = token ? filterItems(cases, term).slice(0, 6) : []
    const groups: SearchGroup[] = [
        { title: 'ROUTES', icon: 'route', items: pages },
        { title: 'THREAT INTELLIGENCE', icon: 'actor', items: profiles },
        { title: 'CASES', icon: 'case', items: tickets },
        { title: 'SAVED SEARCHES', icon: 'route', items: filterItems(savedSearches, term).slice(0, 4) },
        { title: 'WATCHLISTS', icon: 'actor', items: filterItems(watchTerms, term).slice(0, 4) },
    ]
    const results = groups.flatMap(group => group.items)
    const pending = loading || casesLoading
    const unmatched = Boolean(term && !pages.length && !profiles.length && !tickets.length)
    const selected = index !== null && results[index] ? index : unmatched ? -1 : 0
    const active = results[selected]
    const activeId = active && 'site-search-result-' + active.id
    useEffect(() => {
        if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' })
    }, [activeId])
    useEffect(() => {
        if (!submitted || handled.current || (pending && !pages.length)) return
        handled.current = true
        if (active) {
            router.push(active.href)
            close()
        } else if (term) ask()
        else setSubmitted(false)
    }, [submitted, pending, pages.length, active, term, router, close, ask])

    return <>
        <div className='flex h-16 items-center gap-2 border-b border-ui-border px-3 sm:gap-3 sm:px-4'>
            {unmatched && !pending ? <Sparkles aria-label='Ask AI' className='h-5 w-5 text-ui-text' />
                : <Search className='h-5 w-5 text-ui-muted' />}
            <input autoFocus role='combobox' aria-expanded={results.length > 0} aria-controls='site-results'
                aria-label='Search routes and workspace' aria-activedescendant={activeId}
                value={query}
                onChange={event => { setQuery(event.target.value); select(null); setSubmitted(false); handled.current = false }}
                onKeyDown={event => {
                    if (event.nativeEvent.isComposing) return
                    if (event.key === 'Enter' && (term || active)) {
                        event.preventDefault()
                        setSubmitted(true)
                    } else if (results.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
                        event.preventDefault()
                        select((selected + (event.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length)
                    }
                }}
                placeholder='Search routes, cases, threat actors or ask AI.'
                className='h-full min-w-0 flex-1 bg-transparent text-base text-ui-text outline-none placeholder:text-ui-muted sm:text-lg' />
            {pending && <Loader2 className='h-4 w-4 animate-spin text-ui-muted' />}
            {children}
        </div>
        <div className='max-h-[60dvh] overflow-auto p-3'>
            {unmatched && !pending && <button type='button' onClick={ask}
                className='flex w-full items-center gap-3 rounded-lg bg-ui-raised px-3 py-3 text-sm text-ui-text'>
                <Sparkles className='h-4 w-4' />Ask AI<span className='ml-auto text-ui-muted'>Enter ↵</span>
            </button>}
            <div id='site-results' role='listbox' aria-label='Search results'>
                {groups.map(group => <ResultGroup key={group.title} {...group} selectedIndex={selected}
                    startIndex={results.indexOf(group.items[0])} onSelect={close} onSelectIndex={select} />)}
            </div>
        </div>
    </>
}
