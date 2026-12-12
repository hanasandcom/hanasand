import type { NextRequest } from 'next/server'
import { proxyTiRequest } from '../_tiProxy'

export async function GET(request: NextRequest) {
    return proxyTiRequest(request, '/v1/dwm/exposure-queue', { method: 'GET' })
}
