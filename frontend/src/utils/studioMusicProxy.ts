import { NextRequest, NextResponse } from 'next/server'
import config from '@/config'
import requireApiSession, { type ApiSessionIdentity } from '@/utils/proxy/requireApiSession'
import { isHanasandOrganizationMember } from '@/utils/organizations/hanasandMembership'
import serverDeviceProofHeaders from '@/utils/auth/serverDeviceProofHeaders'

// Music libraries always live in the Hanasand API database. The local ACE-Step
// service generates audio, but localhost must never create a second music library.
function studioMusicApiBase() {
    return process.env.NODE_ENV === 'development' ? 'https://api.hanasand.com/api' : config.url.api.replace(/\/$/, '')
}

export async function authorizeStudioMusic(request: NextRequest): Promise<{ identity: ApiSessionIdentity } | { response: NextResponse }> {
    const origin = request.headers.get('origin')
    if (request.method !== 'GET' && (!origin || !URL.canParse(origin) || new URL(origin).host !== request.headers.get('host'))) {
        return { response: NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 }) }
    }
    const access = await requireApiSession(request)
    if ('response' in access) return access
    try {
        const member = await isHanasandOrganizationMember(access.identity.token, access.identity.id, access.identity, studioMusicApiBase())
        if (!member) {
            return { response: NextResponse.json({ error: 'Hanasand organization membership is required.' }, { status: 403 }) }
        }
        return access
    } catch (error) {
        console.error('Studio music membership check failed', error)
        return { response: NextResponse.json({ error: 'Organization membership could not be checked.' }, { status: 503 }) }
    }
}

export function studioMusicApiUrl(path: string) { return `${studioMusicApiBase()}/studio/music/${path.replace(/^\//, '')}` }
export async function studioMusicHeaders(identity: ApiSessionIdentity, json = false) {
    return { ...await serverDeviceProofHeaders(identity), Authorization: `Bearer ${identity.token}`, id: identity.id, ...(json ? { 'Content-Type': 'application/json' } : {}) }
}
