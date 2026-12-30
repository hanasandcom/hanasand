import serverDeviceProofHeaders from '@/utils/auth/serverDeviceProofHeaders'
import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'
import { DashboardPage } from 'hanasand/dashboard'
import config from '@/config'
import BusinessView from './view'

export default async function Page() {
    const jar = await cookies()
    const id = jar.get('id')?.value
    const token = jar.get('access_token')?.value
    if (!id || !token || jar.has('impersonation_token')) notFound()
    const res = await fetch(`${config.url.api}/commercial/business-report`, {
        headers: { ...await serverDeviceProofHeaders(), id, Authorization: `Bearer ${token}` },
        cache: 'no-store', signal: AbortSignal.timeout(15000),
    }).catch(() => null)
    if (res?.status === 401 || res?.status === 403) notFound()
    return <DashboardPage>
        {res?.ok ? <BusinessView report={await res.json()} /> : <p>Business data is temporarily unavailable.</p>}
    </DashboardPage>
}
