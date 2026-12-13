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
) {
    const action = ACTION_BY_TOOL[tool.action]
    if (!action) return null
    const response = await aiClientRequest('/ai/agent-tools', {
        method: 'POST',
        body: JSON.stringify({ action, host: tool.host, task: tool.task, conversationId }),
    })
    if (!response.ok) {
        const error = await response.json().catch(() => ({})) as { error?: string }
        return { ok: false, message: error.error || 'Host inventory request failed.' }
    }
    if (action !== 'run_host_task' || !response.body) {
        return { ok: true, message: JSON.stringify(await response.json(), null, 2) }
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
