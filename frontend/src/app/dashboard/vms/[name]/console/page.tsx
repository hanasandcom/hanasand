import VmConsole from '@/components/vms/consoleClient'
import { DashboardPage } from 'hanasand/dashboard'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { activeOrganizationId } from '@/utils/organizations/serverWorkspace'
import { lookupConsoleVm } from '@/utils/vms/lookupConsoleVm'

export default async function Page({ params }: { params: Promise<{ name: string }> }) {
    const { name } = await params
    const store = await cookies()
    const token = store.get('access_token')?.value
    const userId = store.get('id')?.value
    if (!token || !userId) redirect('/vms')

    const organizationId = await activeOrganizationId()
    const vm = await lookupConsoleVm(name, organizationId, { page: { id: userId, token } })
    if (vm.status !== 200) redirect('/vms')

    return <DashboardPage><VmConsole name={name} workspaceOrganizationId={organizationId || ''} /></DashboardPage>
}
