import { findLatestAssistantIndex } from './conversationModel'

export function applyToolProgress(conversation: AIConversation, message: GptSocketMessage) {
    const toolId = message.toolId
    if (!toolId) return conversation
    const messages = [...conversation.messages]
    const assistantIndex = findAssistantMessageIndex(messages, message)
    if (assistantIndex < 0) return conversation
    const assistant = messages[assistantIndex]
    if (toolId === 'model_queue') {
        const toolProgressLabel = message.toolState === 'running' ? sanitizeProgressLabel(message.toolProgressLabel) : null
        messages[assistantIndex] = { ...assistant, metadata: { ...assistant.metadata, toolProgressLabel } }
        return { ...conversation, messages }
    }
    const activities = Array.isArray(assistant.metadata?.toolActivities)
        ? assistant.metadata.toolActivities.filter(isSafeToolActivity)
        : []
    const activityIndex = activities.findIndex((entry) => entry.id === toolId)
    const worker = /^agent-([1-9]|1\d|20)-start-\d+$/.test(toolId)
    const previous = activities[activityIndex]
    const update = sanitizeProgressLabel(message.toolProgressLabel, worker ? 800 : 120)
    const toolLabel = sanitizeProgressLabel(message.toolLabel, 120)
    const webLabel = toolId.startsWith('browser_task_') ? 'Using browser'
        : toolId.startsWith('search_web_') ? 'Searching the web' : undefined
    const steps = previous?.steps || []
    const timing = message.execution
    const now = Date.now()
    const activity = {
        startedAt: timing?.startedAt || previous?.startedAt || now,
        endedAt: message.toolState === 'running' ? undefined : timing?.endedAt || now,
        ...(timing ? { execution: { ...previous?.execution, ...timing } } : {}),
        id: toolId,
        ...(message.webActivity ? { webActivity: message.webActivity } : {}),
        ...(typeof message.agentReply === 'string' ? { reply: message.agentReply } : {}),
        ...(worker && typeof message.agentDelta === 'string'
            ? { reply: (previous?.reply || '') + message.agentDelta } : {}),
        ...(!worker && update && update !== steps.at(-1) ? { steps: [...steps.slice(-11), update] } : {}),
        // Failed calls are emitted with toolLabel but no progress label. Keeping
        // that identity prevents a real failed tool from appearing as generic work.
        label: update || toolLabel || previous?.label || webLabel || 'Working on your request',
        state: message.toolState || 'running',
        ...(message.toolTargets?.length ? { targets: message.toolTargets.map((target) => ({
            id: target.id,
            name: target.name,
            type: target.type,
            owner: target.owner, organization: target.organization,
            cpu: target.cpu, memory: target.memory, services: target.services, installed: target.installed,
            ...(target.os ? { os: target.os } : {}),
            ...(target.state ? { state: target.state } : {}),
            ...(typeof target.canManage === 'boolean' ? { canManage: target.canManage } : {}),
        })) } : {}),
    }
    if (activityIndex >= 0) activities[activityIndex] = { ...activities[activityIndex], ...activity }
    else activities.push(activity)
    const nextMetadata = {
        ...(assistant.metadata || {}),
        toolActivities: activities, lastProgressAt: Date.now(),
        ...(message.toolState === 'running' && message.toolProgressLabel
            ? { toolProgressLabel: sanitizeProgressLabel(message.toolProgressLabel) }
            : { toolProgressLabel: null }),
    }
    messages[assistantIndex] = { ...assistant, metadata: nextMetadata }
    return { ...conversation, updatedAt: new Date().toISOString(), messages, metrics: message.metrics || conversation.metrics }
}

export function findAssistantMessageIndex(messages: AIConversationMessage[], event: GptSocketMessage) {
    const eventId = event.assistantMessageId || event.turnId
    if (eventId) {
        // A stable ID is authoritative. Falling back to the latest assistant row
        // can attach a late event to a different turn in another tab.
        return messages.findIndex((entry) => entry.role === 'assistant' && entry.id === eventId)
    }
    return findLatestAssistantIndex(messages)
}

function sanitizeProgressLabel(value?: string, limit = 120) {
    return typeof value === 'string'
        ? value.replace(/\p{Cc}/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, limit)
        : ''
}

function isSafeToolActivity(value: unknown): value is {
    id: string
    startedAt?: number
    execution?: GptSocketMessage['execution']
    reply?: string
    steps?: string[]
    label: string
    state: 'running' | 'completed' | 'error'
    targets?: Array<{ id: string, name: string, type: 'vm' | 'host' | 'repository', state?: string, owner?: string; organization?: string; os?: string; cpu?: string; memory?: string; services?: string[]; installed?: string[], canManage?: boolean }>
} {
    if (!value || typeof value !== 'object') return false
    const row = value as Record<string, unknown>
    if (typeof row.id !== 'string' || typeof row.label !== 'string'
        || !['running', 'completed', 'error'].includes(String(row.state))) return false
    if (row.steps !== undefined && (!Array.isArray(row.steps) || row.steps.some(step => typeof step !== 'string'))) return false
    if (row.targets !== undefined) {
        if (!Array.isArray(row.targets) || row.targets.some((target) => {
            if (!target || typeof target !== 'object') return true
            const item = target as Record<string, unknown>
            return typeof item.id !== 'string' || typeof item.name !== 'string' || (item.type !== 'vm' && item.type !== 'host' && item.type !== 'repository')
        })) return false
    }
    return true
}

export function sanitizeRemoteUserMessage(value: GptSocketMessage['userMessage']): AIConversationMessage | null {
    if (!value || typeof value.id !== 'string' || !value.id || value.id.length > 160
        || typeof value.content !== 'string') return null
    const files = Array.isArray(value.files) ? value.files.slice(0, 25).flatMap((file) => {
        if (!file || typeof file.name !== 'string' || typeof file.type !== 'string') return []
        return [{
            ...(typeof file.id === 'string' && file.id.length <= 160 ? { id: file.id } : {}),
            name: file.name.slice(0, 180),
            type: file.type.slice(0, 120),
        }]
    }) : []
    const timestamp = typeof value.createdAt === 'string' && Number.isFinite(Date.parse(value.createdAt))
        ? value.createdAt : new Date().toISOString()
    return {
        id: value.id,
        role: 'user',
        content: value.content.slice(0, 20000),
        createdAt: timestamp,
        ...(files.length ? { metadata: { files } } : {}),
    }
}
