export function projectStages(message: AIConversationMessage): string[] {
    const stages = message.metadata?.projectStages
    return Array.isArray(stages) ? stages.filter((line): line is string => typeof line === 'string') : []
}

export function projectProgress(message: AIConversationMessage, stage: string, vm?: unknown) {
    const lines = projectStages(message)
    if (lines.at(-1) === stage) return message
    const history = [...lines.slice(-39), stage]
    const automatic = typeof vm === 'string' && /^sandbox-[a-f0-9]{6}$/.test(vm)
        && /^sandbox-[a-f0-9]{6}$/.test(String(message.metadata?.projectName))
    return { ...message, metadata: { ...(automatic ? { ...message.metadata, projectName: vm } : message.metadata), projectStages: history,
        ...(typeof vm === 'string' ? { projectVm: vm } : {}) } }
}

// Count observed milestones, never simulate progress from elapsed time.
export function completedStages(lines: string[]) {
    const milestones = [
        /^Requesting VM/, /^Starting VM/, /Installing Node.js/i, /Installing Next.js/i,
        /Building Next.js/i, /Starting Next.js/i, /Looking up preview|Syncing workspace/i,
    ]
    return milestones.reduce((count, pattern, index) => lines.some(line => pattern.test(line)) ? index + 1 : count, 0)
}
