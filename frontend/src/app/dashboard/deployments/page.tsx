import { DashboardPage } from 'hanasand/dashboard'
import { loadServices } from './data'
import Center from './center'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Deployments' }

export default async function Page() {
    const data = await loadServices('/deployments')
    return <DashboardPage>{data?<Center {...data}/>:<p>Exit impersonation to manage deployments.</p>}</DashboardPage>
}
