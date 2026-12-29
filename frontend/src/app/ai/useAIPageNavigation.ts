import useAiWorkbench from '@/components/ai/useAiWorkbench'
import { branchChatWithProvider, branchConversation } from '@/components/ai/workbench/branchConversation'
import type { useConversationProvider } from '@/components/ai/workbench/useConversationProvider'

export function useAIPageNavigation(ai: ReturnType<typeof useAiWorkbench>, mode: string,
    pathname: string | null, router: { push: (path: string) => void },
    providerState: ReturnType<typeof useConversationProvider>, closeMobileChats: () => void) {
    function selectConversation(id: string) {
        ai.selectConversation(id)
        if (mode === 'workspace' && pathname !== `/ai/${id}`) router.push(`/ai/${id}`)
    }
    return {
        selectConversation,
        selectFromSidebar: (id: string) => {
            selectConversation(id)
            closeMobileChats()
        },
        branchChat: async (conversation: AIConversation, batch?: AIConversation[]) => {
            if (batch) {
                const preferences = { ...providerState.preferences }
                let failed = 0
                for (const source of batch) {
                    try {
                        const branch = await branchConversation(source)
                        ai.replaceConversation(branch)
                        preferences[branch.id] = providerState.preferences[source.id] || providerState.provider
                    } catch { failed++ }
                }
                providerState.setPreferences(preferences)
                ai.setStatusNotice(failed ? failed + ' chats could not be branched.' : 'Branches created.')
                return
            }
            return branchChatWithProvider(
                conversation, providerState.provider, providerState.preferences,
                providerState.setPreferences, ai.setStatusNotice, (path) => router.push(path),
            )
        },
    }
}
