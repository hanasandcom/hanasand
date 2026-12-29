import { DashboardPage } from 'hanasand/dashboard'
import { loadServices } from '../deployments/data'
import Topology from './topology'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Infrastructure' }

export default async function Page() {
    const data = await loadServices('/infrastructure')
    const launches = data?.deployments.map(({vmName,serviceName,status,conversationId})=>({vmName,serviceName,status,conversationId}))
    return <DashboardPage>{data?<Topology targets={data.targets} launches={launches || []}
        ready={data.ready}/>:<p>Exit impersonation to view infrastructure.</p>}</DashboardPage>
}
