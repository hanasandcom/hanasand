export type Agent = { reply?: string, number: number, label: string, start?: number, end?: number, failed?: boolean,
    tools: { label: string, state: string }[] }

export function groupAgents(rows: unknown) {
    const agents = new Map<number, Agent>()
    if (Array.isArray(rows)) for (const row of rows) {
        if (typeof row?.id !== 'string' || typeof row.label !== 'string') continue
        const match = /^agent-([1-9]|1\d|20)-(queued|start|end|tool)-(\d+)$/.exec(row.id)
        if (!match) continue
        const [, id, phase, value] = match
        const agent: Agent = agents.get(+id) || { number: +id, label: row.label, tools: [] }
        if (phase === 'start') {
            agent.start = +value
            agent.label = row.label
            if (!agent.end && typeof row.reply === 'string') agent.reply = row.reply
        }
        if (phase === 'end') {
            agent.end = +value
            if (typeof row.reply === 'string') agent.reply = row.reply
            agent.failed = row.state === 'error'
        }
        if (phase === 'tool') agent.tools.push({ label: row.label, state: row.state })
        agents.set(+id, agent)
    }
    return Array.from(agents.values())
}
