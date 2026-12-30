import { operations } from './operations'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { DashboardPage } from 'hanasand/dashboard'
import { getAiWorkspace } from '@/utils/ai/getWorkspace'
import { activitySummary } from './activity'
import ActivityCenter from './activityCenter'

export const dynamic = 'force-dynamic'
export const metadata = { title:'AI activity' }

export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ service?: string }> }) {
    const { service } = await searchParams
    const session = await cookies()
    const workspace = await getAiWorkspace({ id:session.get('id')?.value, token:session.get('access_token')?.value })
    if (workspace.authStatus === 'unauthenticated' || workspace.authStatus === 'unauthorized') {
        redirect('/login?path=%2Fagent-activity')
    }
    const request = await headers()
    const acting = session.has('impersonating_id') || session.has('impersonation_token')
        || request.has('x-impersonating-id') || request.has('x-impersonation-token')
    const targets = !acting && workspace.authStatus === 'ready'
        ? operations(workspace.deployments, workspace.repositories, session.get('id')?.value || '') : null
    return <DashboardPage>
        <ActivityCenter selected={typeof service === 'string' ? service : undefined} targets={targets}
            rows={workspace.authStatus === 'ready' ? activitySummary(workspace) : null}/>
    </DashboardPage>
}
