import { activeOrganizationId } from '@/utils/organizations/serverWorkspace'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { DashboardPage } from 'hanasand/dashboard'
import CasesClient from './cases-client'

export const dynamic = 'force-dynamic'
export default async function CasesPage() {
    const cookieStore = await cookies()
    if (!cookieStore.get('id')?.value || !cookieStore.get('access_token')?.value) redirect('/login?path=%2Fcases')
    const organizationId = await activeOrganizationId()
    return <DashboardPage className='h-full min-h-0 grid-rows-[minmax(0,1fr)]'><CasesClient tenantId={organizationId || cookieStore.get('id')?.value} key={organizationId || 'personal'} organizationId={organizationId} /></DashboardPage>
}
