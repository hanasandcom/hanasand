import config from '@/config'
import serverDeviceProofHeaders from '@/utils/auth/serverDeviceProofHeaders'
export async function isHanasandOrganizationMember(token: string, id: string, verifiedSession?: { id: string; token: string; canViewInternalPages?: boolean }, apiBase = config.url.api) {
    // requireApiSession already performed the organization-scoped session check
    // for protected Hanasand routes. Reusing that result avoids a second
    // identity validation (and a second one-use device-proof path).
    if (verifiedSession?.id === id && verifiedSession.token === token && typeof verifiedSession.canViewInternalPages === 'boolean') {
        return verifiedSession.canViewInternalPages
    }
    const response = await fetch(`${apiBase.replace(/\/$/, '')}/thesis/access`, { cache: 'no-store', headers: { ...await serverDeviceProofHeaders(verifiedSession), Authorization: `Bearer ${token}`, id }, signal: AbortSignal.timeout(10000) })
    if (response.status === 401 || response.status === 403) return false
    if (!response.ok) throw new Error('Organization membership could not be checked.')
    const payload = await response.json() as { member?: unknown }
    if (!payload || typeof payload.member !== 'boolean') throw new Error('Organization membership response was invalid.')
    return payload.member
}
