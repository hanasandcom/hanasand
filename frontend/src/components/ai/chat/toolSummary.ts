export function toolSummary(m: AIConversationMessage) {
    return {
        id: m.id, time: m.updatedAt || m.createdAt,
        name: typeof m.metadata?.tool === 'string' ? m.metadata.tool : 'Tool',
        status: m.error || m.metadata?.toolState === 'error' ? 'Failed'
            : m.pending || m.metadata?.toolState === 'running' ? 'Running' : 'Completed',
        detail: m.content?.slice(0, 800),
    }
}
