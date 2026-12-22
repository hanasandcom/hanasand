import { searchSuggestions } from './suggestions'
import { NextRequest, NextResponse } from 'next/server'
import { authApiUrl } from '@/utils/auth/authApiUrl'
import { proxyApiTiRequest } from '../../findings/_tiProxy'

export const dynamic = 'force-dynamic'
// Allow the API's bounded 12-second canonical lookup to complete on a cold recovery replica.
const PUBLIC_TI_SEARCH_TIMEOUT_MS = 13_000

export async function GET(request: NextRequest) {
    const query = request.nextUrl.searchParams.get('q')?.trim() || ''
    if (request.nextUrl.searchParams.get('similar') === '1' && query.length >= 2 && query.length <= 200) {
        return searchSuggestions(query)
    }
    return search(query, 'search')
}

async function search(query: string, endpoint: 'search' | 'actor-match' | 'actor-intent') {
    if (query.length < 2 || query.length > 200) {
        return NextResponse.json({ error: 'invalid_query', message: 'query must contain 2-200 characters' }, { status: 400, headers: { 'cache-control': 'no-store' } })
    }

    try {
        const base = (endpoint !== 'search' && process.env.FRONTEND_INTERNAL_API) || authApiUrl()
        const response = await fetch(`${base.replace(/\/$/, '')}/v1/ti/${endpoint}`, {
            method: 'POST',
            cache: 'no-store',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ query }),
            signal: AbortSignal.timeout(PUBLIC_TI_SEARCH_TIMEOUT_MS),
        })
        return new NextResponse(await response.text(), {
            status: response.status,
            headers: { 'cache-control': 'no-store', 'content-type': response.headers.get('content-type') || 'application/json' },
        })
    } catch {
        return NextResponse.json({ error: 'ti_search_unavailable', message: 'Threat-intelligence search is temporarily unavailable.' }, { status: 502, headers: { 'cache-control': 'no-store' } })
    }
}

export async function POST(request: NextRequest) {
    const match = request.nextUrl.searchParams.get('match')
    if (match === 'actor' || match === 'intent') {
        const body = await request.json().catch(() => null)
        return search(typeof body?.query === 'string' ? body.query.trim() : '', match === 'intent' ? 'actor-intent' : 'actor-match')
    }
    return proxyApiTiRequest(request, '/v1/ti/search', { method: 'POST' })
}
