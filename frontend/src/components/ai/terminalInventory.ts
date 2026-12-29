type TerminalEntry = {
    id: string
    name: string
    kind: string
    state: string
    output: string
}

export function terminalHistory(messages: AIConversationMessage[]) {
    const entries = messages.flatMap((message, index): TerminalEntry[] => {
        const metadata = message.metadata || {}
        if (typeof metadata.projectVm === 'string') return [{ id: metadata.projectVm, kind: 'vm', name: metadata.projectVm, state: String(metadata.toolState || ''), output: message.content }]
        if (!isTerminalMessage(message)) return []
        const targets = Array.isArray(metadata.targets)
            ? metadata.targets.filter((target): target is Record<string, unknown> => Boolean(target && typeof target === 'object'))
            : []
        if (targets.length) return targets.map((target, targetIndex) => {
            const name = firstString(target.name, target.hostname, target.vmName, target.hostName) || `Target ${targetIndex + 1}`
            const kind = firstString(target.kind, target.type, target.targetType) || 'host'
            const id = firstString(target.id, target.hostId, target.vmId) || `${message.id}-${targetIndex}`
            return {
                id,
                name,
                kind,
                state: firstString(target.state, metadata.toolState) || 'ready',
                output: firstString(target.output, target.detail, message.content),
            }
        })
        return [{
            id: firstString(metadata.targetId, metadata.terminalId, metadata.hostId, metadata.vmId) || message.id,
            name: firstString(metadata.targetName, metadata.terminalTarget, metadata.hostName, metadata.vmName, metadata.shareName, metadata.shareId)
                || `${targetKind(metadata)} ${index + 1}`,
            kind: targetKind(metadata),
            state: firstString(metadata.toolState) || 'completed',
            output: message.content,
        }]
    })
    return entries.reverse()
}

export type TerminalTarget = { id: string, name: string, kind: string, href?: string, state?: string, share?: Share }
export function terminalRows(targets: TerminalTarget[], messages: AIConversationMessage[], query: string, recent: string[]) {
    const history: TerminalEntry[] = []
    const used = [...recent]
    for (const message of [...messages].reverse()) {
        const meta = message.metadata
        const activities = Array.isArray(meta?.toolActivities) ? meta.toolActivities : []
        for (const activity of [...activities].reverse()) {
            if (!activity?.execution && !/command|terminal|shell/i.test(activity?.label || '')) continue
            if (Array.isArray(activity.targets)) for (const target of activity.targets) {
                if (typeof target?.id === 'string') used.push(target.id)
                if (typeof target?.name === 'string') used.push(target.name)
            }
        }
        for (const item of terminalHistory([message])) {
            used.push(item.id, item.name)
            history.push(item)
        }
    }
    const ranks = new Map([...used].reverse().map((name, i) => [name.toLowerCase(), i]))
    const results = targets.map(target => {
        const match = history.find(row => row.id === target.id || row.name === target.name || row.name === target.id)
        const rank = Math.max(...[target.kind + ':' + target.id, target.id, target.name].map(value => ranks.get(value.toLowerCase()) ?? -1))
        return { ...target, rank, output: match?.output }
    })
    const missing = history.filter(row => !targets.some(t => t.id === row.id || t.name === row.name || t.id === row.name))
    for (const row of missing) {
        if (!results.some(t => t.id === row.id && t.kind === 'History')) results.push({ ...row, kind: 'History', rank: ranks.get(row.name.toLowerCase()) ?? 0 })
    }
    return results.filter(row => [row.name, row.kind, row.id, row.state].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
        .sort((a,b) => b.rank - a.rank || a.name.localeCompare(b.name))
}

function isTerminalMessage(message: AIConversationMessage) {
    const metadata = message.metadata || {}
    const tool = typeof metadata.tool === 'string' ? metadata.tool : ''
    return tool.includes('container') || metadata.targetType === 'container' || tool.includes('terminal') || tool.includes('host') || tool.includes('vm')
        || metadata.targetType === 'host' || metadata.targetType === 'vm'
        || (metadata.agentTool === true && /(host|vm|terminal)/i.test(message.content))
        || typeof metadata.terminalTarget === 'string'
        || (typeof metadata.agentToolName === 'string' && /host|vm|terminal/i.test(metadata.agentToolName))
}

function targetKind(metadata: Record<string, unknown>) {
    const kind = firstString(metadata.targetType, metadata.kind)
    if (kind === 'host' || kind === 'vm') return kind
    const tool = firstString(metadata.tool, metadata.agentToolName).toLowerCase()
    if (tool.includes('host')) return 'host'
    if (tool.includes('vm')) return 'vm'
    return 'repository terminal'
}

function firstString(...values: unknown[]) {
    return values.find((value): value is string => typeof value === 'string' && value.trim().length > 0) || ''
}
