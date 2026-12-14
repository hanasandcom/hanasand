import useAiWorkbench from '@/components/ai/useAiWorkbench'
import { branchChatWithProvider } from '@/components/ai/workbench/branchConversation'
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
        branchChat: (conversation: AIConversation) => branchChatWithProvider(
            conversation, providerState.provider, providerState.preferences,
            providerState.setPreferences, ai.setStatusNotice, (path) => router.push(path),
        ),
    }
}
