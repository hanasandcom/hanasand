import { useCallback } from 'react'

export function usePromptModelActions(activeConversation: AIConversation | null,
    patchConversation: (id: string, patch: Partial<AIConversation>) => Promise<void>) {
    const setPreferredModel = useCallback(async (preferredModel: string | null) => {
        if (activeConversation) await patchConversation(activeConversation.id, { preferredModel })
    }, [activeConversation, patchConversation])
    const setModelStrategy = useCallback(async (modelStrategy: 'auto' | 'pinned') => {
        if (activeConversation) await patchConversation(activeConversation.id, { modelStrategy })
    }, [activeConversation, patchConversation])
    return { setPreferredModel, setModelStrategy }
}
