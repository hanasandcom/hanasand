import { NextRequest, NextResponse } from 'next/server'
import requireApiSession from '@/utils/proxy/requireApiSession'
import { getDashboardNavigation } from '@/utils/layout/dashboardNavigation'
import {
    canManageHanasandOrganizations, canViewBusinessReport, canViewHanasandInternalPages,
} from '@/utils/organizations/internalPageAccess'
import { readWorkspace, WORKSPACE_COOKIE } from '@/utils/organizations/workspace'
import { loadThesisForRender } from '@/utils/thesis'
import { thesisNavigationFromDocument } from '@/utils/layout/thesisNavigationData'
import { authApiUrl, identityApiUrl } from '@/utils/auth/authApiUrl'
import serverDeviceProofHeaders from '@/utils/auth/serverDeviceProofHeaders'

export const dynamic = 'force-dynamic'
const cors = { 'Access-Control-Allow-Origin': 'https://mail.hanasand.com', 'Access-Control-Allow-Credentials': 'true', 'Vary': 'Origin', 'Cache-Control': 'private, no-store' }

export async function GET(request: NextRequest) {
    const session = await requireApiSession(request)
    if ('response' in session) {
        for (const [key, value] of Object.entries(cors)) session.response.headers.set(key, value)
        return session.response
    }
    const { id, token } = session.identity
    let response: Response
    try {
        response = await fetch(`${identityApiUrl().replace(/\/$/, '')}/organizations`, { cache: 'no-store', signal: AbortSignal.timeout(8000), headers: { ...await serverDeviceProofHeaders({ id, token }), Authorization: `Bearer ${token}`, id } })
    } catch { return NextResponse.json({ error: 'Navigation unavailable' }, { status: 503, headers: cors }) }
    if (!response.ok) return NextResponse.json({ error: 'Navigation unavailable' }, { status: 503, headers: cors })
    const payload = await response.json()
    if (!Array.isArray(payload.organizations)) return NextResponse.json({ error: 'Navigation unavailable' }, { status: 503, headers: cors })
    const organizations = payload.organizations
    const internal = canViewHanasandInternalPages(organizations)
    const hasHanasandOrganization = organizations.some((org: { slug?: string, lifecycleStatus?: string }) => org.slug?.toLowerCase() === 'hanasand' && org.lifecycleStatus === 'active')
    const thesis = hasHanasandOrganization ? await loadThesisForRender(token, id).catch(() => null) : null
    const workspace = readWorkspace(request.cookies.get(WORKSPACE_COOKIE)?.value, id)
    let hasVMs = internal
    if (!hasVMs && !id.startsWith('svc_')) {
        try {
            const vmResponse = await fetch(`${authApiUrl().replace(/\/$/, '')}/vms/${encodeURIComponent(id)}`, { cache: 'no-store', signal: AbortSignal.timeout(8000), headers: { ...await serverDeviceProofHeaders({ id, token }), Authorization: `Bearer ${token}`, id } })
            if (vmResponse.ok) { const vms: unknown = await vmResponse.json(); hasVMs = Array.isArray(vms) && vms.length > 0 }
        } catch { /* The rest of the navigation remains available. */ }
    }
    const sections = getDashboardNavigation({
        id, canViewInternalPages: internal, canManageOrganizations: canManageHanasandOrganizations(organizations),
        canViewBusiness: canViewBusinessReport(organizations), hasHanasandOrganization,
        hasContentOrganization: Boolean(workspace?.organizationId), hasVMs,
        thesisSheets: thesis?.state === 'loaded' ? thesisNavigationFromDocument(thesis.document) : [],
    })
    return NextResponse.json({ sections }, { headers: cors })
}
