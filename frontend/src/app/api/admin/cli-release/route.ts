import type { NextRequest } from 'next/server'
import tokenIsValid from '@/utils/proxy/tokenIsValid'
import { ReleaseError, store } from '@/app/download/releaseStore'
import { chunkSize } from '@/app/download/releaseFiles'

const owners = (process.env.HANASAND_OWNER_USER_IDS || 'eirikhanasand').split(',').map(id => id.trim())

export async function POST(request: NextRequest) {
    const id = request.cookies.get('id')?.value
    const token = request.cookies.get('access_token')?.value
    if (!id || !owners.includes(id) || !token || token.startsWith('hsk_') ||
        request.cookies.has('impersonation_token') || request.headers.get('sec-fetch-site') !== 'same-origin' ||
        request.headers.get('content-type') !== 'application/octet-stream') {
        return new Response('Owner session required.', { status: 403 })
    }
    const auth = await tokenIsValid(token, id, undefined, { includeInternalAccess: true })
    if (!auth.valid || !auth.canEditInternalPages) return new Response('Owner session required.', { status: 403 })
    const params = request.nextUrl.searchParams
    const upload = params.get('upload') || ''
    try {
        switch (params.get('action')) {
            case 'check': return new Response('OK')
            case 'start': return new Response(await store.start())
            case 'chunk': {
                if (Number(request.headers.get('content-length')) > chunkSize) return new Response(null, { status: 413 })
                await store.chunk(upload, params.get('file') || '', Number(params.get('part')), Buffer.from(await request.arrayBuffer()))
                return new Response(null, { status: 204 })
            }
            case 'publish': return new Response(await store.publish(upload))
            default: return new Response(null, { status: 400 })
        }
    } catch (error) {
        if (error instanceof ReleaseError) return new Response(error.message, { status: 400 })
        return new Response('Could not save this release.', { status: 500 })
    }
}
