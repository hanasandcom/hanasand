import { cookies } from 'next/headers'
import { DashboardPage } from 'hanasand/dashboard'
import Notifications from './inbox'

export const metadata = { title: 'Notifications' }

export default async function Page() {
    const account = (await cookies()).get('id')?.value
    return <DashboardPage>{account && <Notifications account={account}/>}</DashboardPage>
}
