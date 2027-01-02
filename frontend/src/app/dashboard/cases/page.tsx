import { exposureFields } from '@/components/ti/exposure'
import { activeOrganizationId } from '@/utils/organizations/serverWorkspace'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { DashboardPage } from 'hanasand/dashboard'
import CasesClient from './cases-client'
import { contextualLoginPath, firstSearchParam } from '../findings/searchParams'

export const dynamic = 'force-dynamic'
export default async function CasesPage({ searchParams }: {
    searchParams?: Promise<Record<string, string | string[] | undefined>>
} = {}) {
    const [cookieStore, params] = await Promise.all([cookies(), searchParams])
    if (!cookieStore.get('id')?.value || !cookieStore.get('access_token')?.value) {
        const row = exposureFields(firstSearchParam(params?.investigate) || '', firstSearchParam(params?.exposure) || '',
            firstSearchParam(params?.claimant), firstSearchParam(params?.observed))
        const returnPath = contextualLoginPath('/cases', { ...params, exposure: row?.kind, claimant: row?.name, observed: firstSearchParam(params?.source) === 'sandbox' ? firstSearchParam(params?.observed) : row?.day },
            ['investigate', 'exposure', 'claimant', 'observed', 'source', 'peer', 'signal', 'requests', 'screenshots', 'downloads', 'draft', 'alert', 'org', 'organizationId', 'orgId'])
        redirect(`/login?path=${encodeURIComponent(returnPath)}`)
    }
    const organizationId = firstSearchParam(params?.org) || firstSearchParam(params?.organizationId)
        || firstSearchParam(params?.orgId) || await activeOrganizationId()
    const alertId = firstSearchParam(params?.alert)
    return <DashboardPage className='h-full min-h-0 grid-rows-[minmax(0,1fr)]'><CasesClient tenantId={organizationId || cookieStore.get('id')?.value} key={organizationId || 'personal'} organizationId={organizationId} initialAlertId={alertId} /></DashboardPage>
}
