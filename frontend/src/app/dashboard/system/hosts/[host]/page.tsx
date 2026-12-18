import { cookies } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { DashboardPage } from 'hanasand/dashboard'
import { getProfileSshKeysFromIdentity } from '@/utils/profileSshKeysServer'
import { systemExpiredSessionPath } from '../../systemRoutes'
import HostDetails from '../hostDetails'

export default async function Page({ params }: { params: Promise<{ host: string }> }) {
    const { host } = await params
    if (host !== 'inspur' && host !== 'ovh') notFound()
    const store = await cookies()
    const id = store.get('id')?.value
    const token = store.get('access_token')?.value
    if (!id || !token) redirect(systemExpiredSessionPath('/system/hosts/' + host))
    const keys = await getProfileSshKeysFromIdentity(id, token).catch(() => null)
    return <DashboardPage><HostDetails key={host} host={host} keys={keys} /></DashboardPage>
}
