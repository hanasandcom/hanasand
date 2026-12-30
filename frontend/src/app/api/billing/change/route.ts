import { NextRequest, NextResponse } from 'next/server'
import { proxyOrganizationApiRequest } from '@/app/api/organizations/_organizationApiProxy'

export async function POST(request: NextRequest) {
    const site = new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://hanasand.com').origin
    if (request.headers.get('origin') !== site || !request.headers.get('content-type')?.startsWith('application/json'))
        return NextResponse.json({}, { status: 403 })
    return proxyOrganizationApiRequest(request, '/billing/change', { method: 'POST', timeoutMs: 55000 })
}
