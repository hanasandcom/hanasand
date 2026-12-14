import { aiClientRequest } from '@/utils/ai/client'
import type { AiToolCall } from './aiToolTypes'

const ACTION_BY_TOOL: Partial<Record<AiToolCall['action'], string>> = {
    list_my_vms: 'list_vms',
    list_hosts: 'list_hosts',
    inspect_host: 'inspect_host',
    run_host_task: 'run_host_task',
}

export async function runInfrastructureTool(
    tool: AiToolCall,
    conversationId: string,
    onProgress?: (event: Record<string, unknown>) => void,
    isAuthenticated = true,
) {
    const action = ACTION_BY_TOOL[tool.action]
    if (!action) return null
    if (!isAuthenticated) {
        return { ok: false, message: 'You appear to be signed out. Sign in to your Hanasand account to access hosts and virtual machines.' }
    }
    const response = await aiClientRequest('/ai/agent-tools', {
        method: 'POST',
        body: JSON.stringify({ action, host: tool.host, task: tool.task, conversationId }),
    })
    if (!response.ok) {
        const error = await response.json().catch(() => ({})) as { error?: string }
        const message = response.status === 401 || response.status === 403
            ? 'You appear to be signed out or your session has expired. Sign in to access hosts and virtual machines.'
            : error.error || 'Host inventory request failed.'
        return { ok: false, message }
    }
    if (action !== 'run_host_task' || !response.body) {
        const result = await response.json() as Record<string, unknown>
        const targetType = action === 'list_vms' ? 'vm' : 'host'
        const targetKey = action === 'list_vms' ? 'vms' : 'hosts'
        const targetValue = action === 'inspect_host' ? result.host : result[targetKey]
        const targetRows = Array.isArray(targetValue) ? targetValue : targetValue ? [targetValue] : []
        const toolTargets = targetRows.flatMap((value) => {
            if (!value || typeof value !== 'object') return []
            const row = value as Record<string, unknown>
            if (typeof row.id !== 'string' || typeof row.name !== 'string') return []
            return [{
                id: row.id,
                name: row.name,
                type: targetType,
                state: String(row.status || 'available'),
                detail: JSON.stringify(row),
            }]
        })
        onProgress?.({
            toolState: 'completed',
            toolDetail: `Found ${toolTargets.length} ${targetType}${toolTargets.length === 1 ? '' : 's'}.`,
            toolTargetType: toolTargets.length === 1 ? targetType : undefined,
            toolTargetId: toolTargets.length === 1 ? toolTargets[0].id : undefined,
            toolTargetName: toolTargets.length === 1 ? toolTargets[0].name : undefined,
            toolTargets,
        })
        return { ok: true, message: JSON.stringify(result, null, 2) }
    }

    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let pending = ''
    const output: string[] = []
    while (true) {
        const { done, value } = await reader.read()
        pending += decoder.decode(value || new Uint8Array(), { stream: !done })
        const lines = pending.split('\n')
        pending = lines.pop() || ''
        for (const line of lines) {
            if (!line) continue
            const event = JSON.parse(line) as Record<string, unknown>
            onProgress?.(event)
            if (typeof event.text === 'string') output.push(event.text)
            if (event.type === 'error') return { ok: false, message: String(event.error || 'Host task failed.') }
            if (event.type === 'complete') {
                return {
                    ok: event.ok === true,
                    message: output.join('') || String(event.output || 'Deployment completed.'),
                }
            }
        }
        if (done) break
    }
    return { ok: false, message: 'Host task ended before reporting completion.' }
}
