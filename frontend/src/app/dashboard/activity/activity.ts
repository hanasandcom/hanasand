import { toolSummary } from '@/components/ai/chat/toolSummary'

export function activitySummary({ conversations, runtimeState: runtime, deployments }: AIWorkspaceBundle) {
    return conversations.filter(c => !c.archivedAt).map(c => {
        const messages = c.messages || []
        const last = messages.at(-1)
        const tools = messages.filter(m => m.role === 'tool').map(toolSummary)
        const latest = runtime?.lastToolRun
        if (latest && latest.conversationId === c.id &&
            (!tools.length || Date.parse(latest.updatedAt) > Date.parse(tools[tools.length-1].time))) {
            tools.push({ id: 'runtime', name: latest.label, time: latest.updatedAt, detail: latest.detail?.slice(0,800) || '',
                status: latest.state === 'running' ? 'Running' : latest.state === 'error' ? 'Failed' : 'Completed' })
        }
        const active = runtime?.activeConversationId === c.id && ['preparing','generating'].includes(runtime.status)
        const status = active || last?.pending ? 'Running' : last?.error ? 'Failed' : 'Recent'
        const services = deployments.filter(d => d.conversationId === c.id)
            .sort((a,b)=> Date.parse(b.updatedAt)-Date.parse(a.updatedAt)).slice(0,3)
            .map(({ id, status, serviceName, vmName }) => ({ id, status, serviceName, vmName }))
        return { id:c.id, title:c.title || 'Untitled', model:c.activeModel || c.preferredModel, status,
            time:c.updatedAt, tools:tools.slice(-15).reverse(), count:tools.length, services }
    }).sort((a,b) => Number(b.status === 'Running')-Number(a.status === 'Running') || Date.parse(b.time)-Date.parse(a.time))
}
