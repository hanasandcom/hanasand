import { Suspense } from 'react'
import VMs from '@/components/profile/vms'
import { DashboardDataFallback, DashboardPage } from 'hanasand/dashboard'
import getVMs from '@/utils/vms/fetch/getVMs'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { activeOrganizationId } from '@/utils/organizations/serverWorkspace'
import { decodeInternalHeaderValue } from '@/utils/proxy/internalHeaderValue'

export const dynamic = 'force-dynamic'

export default async function Page({ searchParams }: {
    searchParams?: Promise<Record<string, string | string[] | undefined>>
} = {}) {
    const [cookieStore, params] = await Promise.all([cookies(), searchParams])
    const headerStore = await headers()
    const id = cookieStore.get('id')?.value
    const token = cookieStore.get('access_token')?.value
    const impersonatingId = cookieStore.get('impersonating_id')?.value || decodeInternalHeaderValue(headerStore.get('x-impersonating-id')) || ''
    const impersonationToken = cookieStore.get('impersonation_token')?.value || headerStore.get('x-impersonation-token') || ''
    const requestedHost = Array.isArray(params?.host) ? params.host[0] : params?.host
    const hostFilter = requestedHost && /^[\p{L}\p{N}._:-]{1,128}$/u.test(requestedHost) ? requestedHost : undefined

    if (!id || !token) {
        const route = hostFilter ? `/vms?host=${encodeURIComponent(hostFilter)}` : '/vms'
        return redirect(`/logout?path=${encodeURIComponent(`/login?path=${encodeURIComponent(route)}&expired=true`)}`)
    }

    const effectiveId = impersonatingId || id
    return (
        <DashboardPage>
            <div className='w-full min-w-0'>
                <Suspense fallback={<DashboardDataFallback label='virtual machines' />}>
                    <VMData effectiveId={effectiveId} token={token} id={id} impersonationToken={impersonationToken} hostFilter={hostFilter} />
                </Suspense>
            </div>
        </DashboardPage>
    )
}

async function VMData({ effectiveId, token, id, impersonationToken, hostFilter }: { effectiveId: string, token: string, id: string, impersonationToken: string, hostFilter?: string }) {
    const organizationId = await activeOrganizationId()
    const vms = await getVMs(effectiveId, token, id, impersonationToken, organizationId)
    return <VMs vms={vms} initialNow={Date.now()} hostFilter={hostFilter} />
}
