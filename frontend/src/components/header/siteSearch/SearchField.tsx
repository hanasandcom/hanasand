import {useReports} from './useReports'
import {investigationTerm} from '@/components/ti/investigation'
import {indicator} from '@/components/ti/investigation'
import {IndicatorPreview} from '@/components/ti/IndicatorPreview'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Loader2, Search, Sparkles } from 'lucide-react'
import { currentTool, relatedTools } from '@/utils/routes/toolCatalog'
import { usePathname, useRouter } from 'next/navigation'
import { useCommandRoutes } from './CommandSearch'
import { quickActions } from './quickActions'
import { matchCommand } from './commandRoutes'
import { directIntelligence, intelligenceTarget } from './intelligence'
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
    const lookup = useRef<AbortController | null>(null)
    useEffect(() => () => lookup.current?.abort(), [])
    const term = indicator(query) || query.trim().toLowerCase()
    const direct = directIntelligence(term)
    const reports=useReports(term,token)
    const company=!direct&&term.length>=2&&investigationTerm(query)
    const routes = useCommandRoutes()
    const tool = currentTool(usePathname())
    const related = tool && !term ? relatedTools(tool).filter(item => routes.some(route => route.href === item.href)) : []
    const { cases, actors, savedSearches, watchTerms, loading, casesLoading } = useSearchData(true, token, direct ? '' : term)
    const matches = term && !direct ? matchCommand(routes, term) : []
    const partial = Boolean(matches.length && matches[0].score < 3)
    const pages = (term ? matches : routes).map(({ href, label }) => ({
        id: 'page:' + href, title: label, href, detail: href.includes('?setup=') ? 'Create automation' : 'Page · ' + href,
    }))
    const profiles = direct ? [direct] : actors
    const tickets = token ? filterItems(cases, term).slice(0, 6) : []
    const shortcuts = token && !term ? quickActions.filter(item=>routes.some(r=>r.href===item.href)) : []
    const groups: SearchGroup[] = [
        { title:'QUICK ACTIONS', icon:'route', items:shortcuts.map(item=>({
            id:'quick:'+item.href, title:item.title, href:item.href, detail:'Alt + Shift + '+item.digit,
        })) },
        { title: 'RELATED TOOLS', icon: 'route', items: related.filter(item=>!shortcuts.some(s=>s.href===item.href)).map(item => ({
            id: 'tool:' + item.slug, title: item.title, href: item.href, detail: item.description,
        })) },
        { title: 'ROUTES', icon: 'route', items: pages.filter(page => ![...shortcuts,...related].some(item => item.href === page.href)) },
        { title: 'THREAT INTELLIGENCE', icon: 'actor', items: profiles },
        { title:'SANDBOX',icon:'case',items:reports },
        { title: 'CASES', icon: 'case', items: tickets },
        { title: 'SAVED SEARCHES', icon: 'route', items: filterItems(savedSearches, term).slice(0, 4) },
        { title:'COMPANIES',icon:'actor',items:company&&!actors.length?[{
            title:company,detail:'Company lookup',href:'/ti/'+encodeURIComponent(company),id:'company:'+company,
        }]:[] },
        { title: 'WATCHLISTS', icon: 'actor', items: filterItems(watchTerms, term).slice(0, 4) },
    ]
    const results = groups.flatMap(group => group.items)
    const pending = !direct && (loading || casesLoading)
    const unmatched = Boolean(term && !pages.length && !profiles.length && !tickets.length && !reports.length)
    const manual = index !== null && Boolean(results[index])
    const preferred = partial && profiles.length ? pages.length : 0
    const selected = manual ? index : unmatched ? -1 : preferred
    const active = results[selected]
    const activeId = active && 'site-search-result-' + active.id
    useEffect(() => {
        if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' })
    }, [activeId])
    useEffect(() => {
        if (!submitted || handled.current || (pending && (!pages.length || partial) && !manual)) return
        handled.current = true
        if (active && (manual || !partial || profiles.length)) {
            router.push(active.href)
            close()
        } else if (term) {
            const controller = new AbortController()
            lookup.current = controller
            void intelligenceTarget(query, controller.signal, true).catch(() => null).then(href => {
                if (controller.signal.aborted) return
                const destination = href || active?.href
                if (!destination) return ask()
                router.push(destination)
                close()
            })
        } else setSubmitted(false)
    }, [submitted, pending, pages.length, partial, manual, profiles.length, active, term, query, router, close, ask])

    return <>
        <div className='flex h-16 items-center gap-2 border-b border-ui-border px-3 sm:gap-3 sm:px-4'>
            {unmatched && !pending ? <Sparkles aria-label='Ask AI' className='h-5 w-5 text-ui-text' />
                : <Search className='h-5 w-5 text-ui-muted' />}
            <input autoFocus role='combobox' aria-expanded={results.length > 0} aria-controls='site-results'
                aria-label='Search routes and workspace' aria-activedescendant={activeId}
                value={query}
                onChange={event => {
                    lookup.current?.abort()
                    setQuery(event.target.value)
                    select(null)
                    setSubmitted(false)
                    handled.current = false
                }}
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
                placeholder='Find a page, case or actor, or ask AI'
                className='h-full min-w-0 flex-1 bg-transparent text-base text-ui-text outline-none placeholder:text-ui-muted sm:text-lg' />
            {(submitted || pending) && <Loader2 role='status' aria-label='Searching' className='size-4 animate-spin text-ui-muted motion-reduce:animate-none' />}
            {children}
        </div>
        <div className='max-h-[60dvh] overflow-auto p-3'>
            <IndicatorPreview value={query} close={close}/>
            {tool && !term && <button type='button' className='mb-2 flex w-full items-center gap-2 rounded-lg bg-ui-raised p-3 text-left text-sm'
                onClick={() => { setQuery(tool.prompt); select(null) }}>
                <Sparkles size={16} aria-hidden /> Draft an AI question · {tool.prompt}
            </button>}
            {unmatched && !pending && <button type='button' disabled={submitted} onClick={() => { select(null); setSubmitted(true) }}
                className='flex w-full items-center gap-3 rounded-lg bg-ui-raised px-3 py-3 text-sm text-ui-text'>
                <Sparkles className='h-4 w-4' />{submitted ? 'Checking…' : 'Ask AI'}<span className='ml-auto text-ui-muted'>Enter ↵</span>
            </button>}
            <div id='site-results' role='listbox' aria-label='Search results'>
                {groups.map(group => <ResultGroup key={group.title} {...group} selectedIndex={selected}
                    startIndex={results.indexOf(group.items[0])} onSelect={close} onSelectIndex={select} />)}
            </div>
        </div>
    </>
}
