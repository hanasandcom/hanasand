'use client'

import { useState } from 'react'

type Capture = { captureId: string, source: string, at: string, hash: string }
type Claim = {
    id: string, kind: string, value: string, state: string,
    sources: number, reposts: number, evidence: Capture[]
}
export type EvidenceSnapshot = { generatedAt: string, claims: Claim[] }

const pageSize = 20

export function filterClaims(claims: Claim[], query: string) {
    const needle = query.trim().toLowerCase()
    if (!needle) return claims
    const matches = (value: string) => value.toLowerCase().includes(needle)
    return claims.filter(c => matches(c.id) || matches(c.kind) || matches(c.value)
        || c.evidence.some(e => matches(e.captureId) || matches(e.source)))
}

function utc(value: string) {
    return new Date(value).toISOString().slice(0, 19).replace('T', ' ')
}

function EvidenceRow({ claim }: { claim: Claim }) {
    return <details className='border-t border-ui-border py-3 [overflow-wrap:anywhere]'>
        <summary className='cursor-pointer'>
            <strong>{claim.value || 'Masked'}</strong> · {claim.kind.replaceAll('_', ' ')}
            <span className='ml-2 text-ui-muted'>{claim.state.replaceAll('_', ' ')}</span>
            <span className='mt-1 block text-xs text-ui-muted'>Sources {claim.sources} · Reposts {claim.reposts}</span>
        </summary>
        <p className='mt-2'>Claim <code>{claim.id}</code></p>
        {!claim.evidence.length && <p className='text-ui-muted'>No linked captures</p>}
        {claim.evidence.map((e, i) => <div key={e.captureId + ':' + i} className='mt-2 rounded-md border border-ui-border p-3'>
            <div className='flex flex-wrap justify-between gap-2'>
                <span>{e.source}</span><time dateTime={e.at} className='text-ui-muted'>{utc(e.at)} UTC</time>
            </div>
            <p>Capture <code>{e.captureId}</code></p>
            <p>Hash <code>{e.hash || '—'}</code></p>
        </div>)}
    </details>
}

export default function ClaimEvidence({ snapshot }: { snapshot: EvidenceSnapshot }) {
    const [query, search] = useState('')
    const [first, move] = useState(0)
    const claims = filterClaims(snapshot.claims, query)
    const end = Math.min(first + pageSize, claims.length)
    return <>
        <div className='my-3 flex flex-wrap items-center gap-3'>
            <input type='search' aria-label='Search claims, sources or captures' placeholder='Claim, type, source or ID'
                className='mr-auto rounded-md border border-ui-border bg-ui-panel px-3 py-2'
                value={query} onChange={event => { search(event.target.value); move(0) }} />
            <span className='text-ui-muted'>Updated {utc(snapshot.generatedAt)} UTC</span>
        </div>
        <p className='mb-3 text-ui-muted'>Links show where a claim appeared. Accuracy is unverified.</p>
        <div key={first} className='max-h-[54vh] overflow-auto'>
            {claims.slice(first, end).map(claim => <EvidenceRow key={claim.id} claim={claim} />)}
        </div>
        <div className='mt-3 flex items-center gap-4'>
            <span className='mr-auto'>{claims.length ? (first + 1) + '–' + end + ' of ' + claims.length : 'No matches'}</span>
            <button className='disabled:opacity-50' disabled={!first} onClick={() => move(first - pageSize)}>Previous</button>
            <button className='disabled:opacity-50' disabled={end >= claims.length} onClick={() => move(end)}>Next</button>
        </div>
    </>
}
