import { useEffect, useRef } from 'react'
import type { PromptPortalItem } from '@/utils/promptPortal/store'
import { parseToolCalls } from './toolTags'

export function useChatGPTToolExecution(
    enabled: boolean,
    conversation: AIConversation | null,
    items: PromptPortalItem[],
    execute: (conversation: AIConversation, message: AIConversationMessage) => Promise<void>,
    setStatusNotice: (message: string) => void
) {
    const handledItems = useRef(new Set<string>())

    useEffect(() => {
        if (!enabled || !conversation) return
        for (const item of items) {
            if (item.status !== 'done' || !item.result || handledItems.current.has(item.id)) continue
            if (!parseToolCalls(item.result).length) continue
            handledItems.current.add(item.id)
            const message: AIConversationMessage = {
                id: `${item.id}-chatgpt-response`,
                role: 'assistant',
                content: item.result,
                createdAt: item.completedAt || item.createdAt,
                modelName: 'ChatGPT',
            }
            void execute(conversation, message)
                .catch(() => setStatusNotice('ChatGPT replied, but its requested tool could not run.'))
        }
    }, [conversation, enabled, execute, items, setStatusNotice])
}
