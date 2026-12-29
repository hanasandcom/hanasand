import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { DashboardPage } from 'hanasand/dashboard'
import { getAiWorkspace } from '@/utils/ai/getWorkspace'
import { activitySummary } from './activity'
import ActivityCenter from './activityCenter'

export const dynamic = 'force-dynamic'
export const metadata = { title:'AI activity' }

export default async function ActivityPage() {
    const session = await cookies()
    const workspace = await getAiWorkspace({ id:session.get('id')?.value, token:session.get('access_token')?.value })
    if (workspace.authStatus === 'unauthenticated' || workspace.authStatus === 'unauthorized') {
        redirect('/login?path=%2Fagent-activity')
    }
    return <DashboardPage>
        <ActivityCenter rows={workspace.authStatus === 'ready' ? activitySummary(workspace) : null}/>
    </DashboardPage>
}
