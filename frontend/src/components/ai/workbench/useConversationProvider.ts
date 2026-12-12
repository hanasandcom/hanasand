import { useCallback, useEffect, useState } from 'react'
import {
    parseConversationProviderPreferences,
    setConversationProvider,
    type AssistantProvider,
} from './providerSelection'

const PROVIDER_STORAGE_KEY = 'hanasand.ai.provider-by-conversation.v1'

export function useConversationProvider(conversationId: string) {
    const [preferences, setPreferences] = useState<Record<string, AssistantProvider>>({})
    const provider = conversationId ? preferences[conversationId] || 'hanasand' : 'hanasand'

    useEffect(() => {
        try {
            setPreferences(parseConversationProviderPreferences(window.localStorage.getItem(PROVIDER_STORAGE_KEY)))
        } catch { /* Keep the default provider when saved preferences are unavailable. */ }
    }, [])

    const changeProvider = useCallback((value: AssistantProvider) => {
        if (!conversationId) return
        const updated = setConversationProvider(preferences, conversationId, value)
        setPreferences(updated)
        try { window.localStorage.setItem(PROVIDER_STORAGE_KEY, JSON.stringify(updated)) } catch { /* Keep the current-session choice. */ }
    }, [conversationId, preferences])

    return { provider, preferences, setPreferences, changeProvider }
}
