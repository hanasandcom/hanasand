// Only shortcut an explicit, bare starter request. Custom specifications still need the model.
export function starterRequest(prompt: string) {
    const request = prompt.trim().replace(/^(?:(?:please|pls|can you|can u|could you)\s+)*/i, '')
    const project = /^(?:create|make|start|scaffold) (?:a |an )?(?:new )?(?:next\.?js )?project\b/i.exec(request)
    if (!project) return false
    return /^(?:,? (?:and |then )?(?:open|show|launch) (?:its |the |a )?(?:terminal|console|shell)(?: for it)?)?[.!?]*$/i
        .test(request.slice(project[0].length))
}

export async function runStarter(
    state: import('./useWorkbenchState').WorkbenchState,
    conversation: AIConversation,
    userMessage: AIConversationMessage,
    assistantMessage: AIConversationMessage,
    persistMessage: (conversationId: string, message: AIConversationMessage) => Promise<void>,
    promotion: Promise<void> | null
) {
    await promotion
    if (promotion) state.setPendingConversationDraft(null)
    else await Promise.all([persistMessage(conversation.id, userMessage), persistMessage(conversation.id, assistantMessage)])
    if (state.activeConversationIdRef.current !== conversation.id) return
    const projectName = 'sandbox-' + crypto.randomUUID().slice(0, 6)
    const payload = JSON.stringify({ action: 'create_project', projectName })
    await state.executeAssistantToolsRef.current(conversation, {
        ...assistantMessage, content: '<hanasand-tool>' + payload + '</hanasand-tool>',
    })
}
