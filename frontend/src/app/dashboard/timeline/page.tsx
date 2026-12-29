import { cookies } from 'next/headers'
import { DashboardPage } from 'hanasand/dashboard'
import { getAiWorkspace } from '@/utils/ai/getWorkspace'
import Timeline from './timeline'

export const metadata = {title:'Timeline'}
export default async function Page() {
    const session = await cookies()
    if (session.has('impersonation_token')) return <DashboardPage>Exit impersonation to view your timeline.</DashboardPage>
    const ai = await getAiWorkspace({id:session.get('id')?.value,token:session.get('access_token')?.value})
    const chats = ai.conversations.filter(c=>!c.archivedAt).map(c=>({
        title:c.title || 'Untitled chat',time:c.updatedAt,chat:c.id,kind:'AI',detail:c.activeModel || 'Conversation updated',
    }))
    const releases = ai.releases.map(r=>({
        title:r.vmName,time:r.updatedAt,kind:'Delivery',detail:'Release · '+r.status,chat:r.conversationId,
    }))
    const services = ai.deployments.map(d=>({
        title:d.serviceName,time:d.updatedAt,kind:'Delivery',detail:d.vmName+' · '+d.status,chat:d.conversationId,
    }))
    return <DashboardPage>
        <Timeline initial={[...chats,...releases,...services]} unavailable={ai.authStatus!=='ready'}/>
    </DashboardPage>
}
