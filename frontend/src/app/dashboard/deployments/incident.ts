import { redact } from '@/components/ai/assistant/pageContext'

export function deploymentContext(run: AIDeployment) {
    const events = run.events || []
    const last = events[events.length - 1]
    return redact([
        'Deployment on '+run.serviceName+' on '+run.vmName+'.',
        run.updatedAt+' · '+run.status+' · '+run.stackType,
        last && 'Last step · '+last.stage,
        'Investigate the failure and propose a minimal unified diff with a regression test. Do not make changes.',
    ].filter(Boolean).join('\n'))
}

export function latestPatch(messages: AIConversationMessage[]) {
    for (const message of [...messages].reverse()) {
        if (message.role !== 'assistant' || message.error || message.pending) continue
        const code = message.content.match(/```(?:diff|patch)\s*\n([\s\S]*?)\n```/i)?.[1]
        if (code) return { code: code.slice(0, 24000), truncated: code.length > 24000, time: message.createdAt }
    }
    return null
}
