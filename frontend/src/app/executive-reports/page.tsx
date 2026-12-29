import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { readWorkspace, WORKSPACE_COOKIE } from '@/utils/organizations/workspace'
import ExposureReport from './ExposureReport'

export const metadata = { title: 'Executive exposure report', robots: { index: false, follow: false } }

export default async function ExecutiveReports() {
    const store = await cookies()
    const id = store.get('impersonating_id')?.value || store.get('id')?.value
    if (!id || !store.get('access_token')?.value) redirect('/login?path=%2Fexecutive-reports')
    const workspace = readWorkspace(store.get(WORKSPACE_COOKIE)?.value, id)
    return <ExposureReport key={JSON.stringify([id, workspace?.organizationId])} organizationId={workspace?.organizationId} name={workspace?.name || 'Personal workspace'} />
}
