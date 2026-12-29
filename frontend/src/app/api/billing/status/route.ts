import { NextRequest } from 'next/server'
import { proxyOrganizationApiRequest } from '@/app/api/organizations/_organizationApiProxy'

export async function GET(request: NextRequest) {
    return proxyOrganizationApiRequest(request, '/billing/subscription', { method: 'GET' })
}

export async function POST(request: NextRequest) {
    if (request.headers.get('origin') !== new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://hanasand.com').origin) {
        return new Response(null, { status: 403 })
    }
    if (request.nextUrl.searchParams.has('limit')) return proxyOrganizationApiRequest(request,
        '/billing/checkout-limit', { method: 'POST' })
    return proxyOrganizationApiRequest(request, '/billing/package-seats', { method: 'POST' })
}
