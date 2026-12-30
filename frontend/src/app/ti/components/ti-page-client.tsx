'use client'

import { RelatedEvidence } from '@/components/ti/RelatedEvidence'
import { InvestigationLinks } from '@/components/ti/InvestigationLinks'
import { usePublicTiPageEffects } from '../pageClientShared'
import { addSavedSearch, parseSavedSearches, persistSavedSearches, removeSavedSearch, TI_SAVED_SEARCHES_KEY, type SavedSearch } from '../savedSearches'
import { getCookie } from 'hanasand/cookies'
import { rememberSearch } from '@/components/ti/searchSuggestions'
import { SyntheticEvent, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import ActorToolbar from './actor-toolbar'
import EmptyState from './empty-state'
import Results from './results'
import SearchLoading from './search-loading'
import type { TiSearchResponse } from '@/utils/ti/search'
import { searchPublicTiResult } from '../publicResult'
import SearchWorkspaceControls from './search-workspace-controls'

export default function TiPageClient({ initialQuery, initialResult }: { initialQuery: string; initialResult: TiSearchResponse | null }) {
    const router = useRouter()
    const [query, setQuery] = useState(initialResult?.query ?? initialQuery)
    const [result, setResult] = useState<TiSearchResponse | null>(initialResult)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const [savedSearches, setSavedSearches] = useState<SavedSearch[]>([])
    const [savedSearchesFromAccount, setSavedSearchesFromAccount] = useState(false)
    const [savedSearchError, setSavedSearchError] = useState('')
    const activeQueryRef = useRef((initialResult?.query ?? initialQuery).trim().toLowerCase())
    const requestSeqRef = useRef(0)
    usePublicTiPageEffects({ initialQuery, initialResult, query, result, setBusy, setError, setQuery, setResult, activeQueryRef, requestSeqRef })
    useEffect(() => {
        if (busy || result?.queryKind !== 'actor') return
        let stopped = false
        let pending = false
        const timer = window.setInterval(async () => {
            if (pending || document.hidden) return
            pending = true
            const seq = requestSeqRef.current
            try {
                const next = await searchPublicTiResult(result.query, { bypassCache: true })
                if (next && !stopped && seq === requestSeqRef.current && next.query === result.query && next.queryKind === 'actor'
                    && next.recentActivity.length) setResult(next)
            } catch {
                // Keep the last report until the next refresh.
            } finally {
                pending = false
            }
        }, 300000)
        return () => {
            stopped = true
            window.clearInterval(timer)
        }
    }, [busy, result])
    useEffect(() => {
        const token = getCookie('access_token')
        const id = getCookie('id')
        if (token && id) {
            setSavedSearchesFromAccount(true)
            fetch('/api/backend/ti/saved-searches', { headers: { Authorization: `Bearer ${token}`, id }, cache: 'no-store' })
                .then(response => response.ok ? response.json() : null)
                .then(payload => {
                    if (Array.isArray(payload?.savedSearches)) setSavedSearches(parseSavedSearches(payload.savedSearches, true))
                    else setSavedSearchError('Account-saved searches are temporarily unavailable.')
                })
                .catch(() => setSavedSearchError('Account-saved searches are temporarily unavailable.'))
            return
        }
        try {
            const stored = JSON.parse(window.localStorage.getItem(TI_SAVED_SEARCHES_KEY) || '[]')
            setSavedSearches(parseSavedSearches(stored))
        } catch {
            setSavedSearches([])
        }
    }, [])
    async function executeSearch(clean: string) {
        if (!clean) return
        rememberSearch(clean)
        const requestSeq = requestSeqRef.current + 1
        requestSeqRef.current = requestSeq
        setBusy(true)
        setError('')
        setQuery(clean)
        const cleanKey = clean.toLowerCase()
        activeQueryRef.current = cleanKey
        router.push(`/ti/${encodeURIComponent(clean)}`)
        try {
            const next = await searchPublicTiResult(clean, { preferCached: true })
            if (requestSeqRef.current !== requestSeq || activeQueryRef.current !== cleanKey) return
            if (!next) {
                setError('Threat intelligence search is temporarily unavailable.')
                return
            }
            setResult(next)
        } finally {
            if (requestSeqRef.current === requestSeq) setBusy(false)
        }
    }
    async function submit(event: SyntheticEvent<HTMLFormElement>) {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        await executeSearch(String(form.get('q') ?? query).trim())
    }
    async function saveCurrentSearch() {
        const clean = query.trim()
        if (!clean) return
        setSavedSearchError('')
        const previous = savedSearches
        const next = addSavedSearch(savedSearches, clean, new Date().toISOString())
        setSavedSearches(next)
        const token = getCookie('access_token')
        const id = getCookie('id')
        if (token && id) {
            try {
                const response = await fetch('/api/backend/ti/saved-searches', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, id }, body: JSON.stringify({ query: clean }) })
                if (!response.ok) throw new Error('save_failed')
            } catch {
                setSavedSearches(previous)
                setSavedSearchError('Could not save this search to your account. Try again.')
            }
        } else {
            persistSavedSearches(window.localStorage, next)
        }
    }
    async function handleRemoveSavedSearch(queryToRemove: string) {
        setSavedSearchError('')
        const previous = savedSearches
        const next = removeSavedSearch(savedSearches, queryToRemove)
        setSavedSearches(next)
        const token = getCookie('access_token')
        const id = getCookie('id')
        if (token && id) {
            const params = new URLSearchParams({ query: queryToRemove })
            try {
                const response = await fetch(`/api/backend/ti/saved-searches?${params}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}`, id } })
                if (!response.ok) throw new Error('remove_failed')
            } catch {
                setSavedSearches(previous)
                setSavedSearchError('Could not remove this search from your account. Try again.')
            }
        } else {
            persistSavedSearches(window.localStorage, next)
        }
    }
    function handleQueryChange(value: string) {
        setQuery(value)
        const cleanKey = value.trim().toLowerCase()
        activeQueryRef.current = cleanKey
        if (!cleanKey) {
            setResult(null)
            return
        }
        if (result && result.query.trim().toLowerCase() !== cleanKey) {
            setResult(null)
        }
    }
    const visible = result
    const hasUsableResult = Boolean(visible && visible.status !== 'unavailable' && (
        visible.actorIdentity?.catalogMatched ||
        visible.summary.trim() ||
        visible.sources.length ||
        visible.recentActivity.length
    ))
    if (busy) return <SearchLoading query={query} />
    if (visible?.queryKind === 'actor' && hasUsableResult && !error) {
        return <main className='mx-auto grid w-full min-w-0 max-w-3xl grid-cols-1 gap-4 pt-1 pb-8'>
            <ActorToolbar saved={savedSearches.some(item => item.query.toLowerCase() === visible.query.toLowerCase())}
                save={saveCurrentSearch} refresh={() => void executeSearch(visible.query)} error={savedSearchError} />
            <Results key={visible.query} result={visible} error={error} />
            <InvestigationLinks source='ti' value={visible.query} />
            <RelatedEvidence key={visible.query} result={visible} />
        </main>
    }
    return (
        <div className={visible
            ? 'mx-auto grid w-full min-w-0 max-w-7xl grid-cols-1 gap-5'
            : 'mx-auto grid min-h-[calc(100vh-9rem)] w-full max-w-[45rem] place-content-center gap-5 py-10'}>
            <SearchWorkspaceControls
                query={query}
                busy={busy}
                visible={Boolean(visible)}
                error={error}
                hasUsableResult={hasUsableResult}
                savedSearches={savedSearches}
                savedSearchesFromAccount={savedSearchesFromAccount}
                savedSearchError={savedSearchError}
                onSubmit={submit}
                onQueryChange={handleQueryChange}
                onSearch={value => void executeSearch(value)}
                onSave={saveCurrentSearch}
                onRemoveSavedSearch={handleRemoveSavedSearch}
            />
            {visible && <InvestigationLinks source='ti' value={visible.query} />}
            {visible && <RelatedEvidence key={visible.query} result={visible}/>}
            {visible ? <Results result={visible} error={error} /> : <EmptyState />}
        </div>
    )
}
