import { NextRequest, NextResponse } from 'next/server'
import { fetchSharedIncidentFeed } from '@/utils/dwm/sharedIncidentFeed'

// Legacy path kept as a compatibility alias for /api/public/incidents.
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
    const response = await fetchSharedIncidentFeed(request.nextUrl.searchParams, { timeoutMs: 5_000 })
    const headers = new Headers(response.headers)
    headers.set('content-type', response.headers.get('content-type') || 'application/json')
    headers.set('cache-control', response.ok ? 'private, no-store' : 'no-store')
    return new NextResponse(response.body, { status: response.status, headers })
}
