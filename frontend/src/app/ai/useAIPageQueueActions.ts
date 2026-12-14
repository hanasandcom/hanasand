import useAiWorkbench from '@/components/ai/useAiWorkbench'
import type { usePromptPortal } from '@/components/ai/workbench/usePromptPortal'

export function useAIPageQueueActions(ai: ReturnType<typeof useAiWorkbench>,
    portal: ReturnType<typeof usePromptPortal>, usingChatGPT: boolean) {
    function mutate(action: 'edit' | 'delete' | 'reorder' | 'prioritize', id: string, extra: Record<string, unknown> = {}) {
        const item = portal.items.find(candidate => candidate.id === id)
        if (item) void portal.mutate(action, item, extra)
    }
    return {
        mutate,
        move: (id: string, direction: 'up' | 'down') => usingChatGPT
            ? mutate('reorder', id, { direction }) : ai.moveQueuedPrompt(id, direction),
        edit: (id: string, prompt: string) => usingChatGPT
            ? mutate('edit', id, { prompt }) : ai.editQueuedPrompt(id, prompt),
        remove: (id: string) => usingChatGPT ? mutate('delete', id) : ai.deleteQueuedPrompt(id),
        sendNext: (id: string) => usingChatGPT ? mutate('prioritize', id) : ai.sendQueuedPromptNext(id),
    }
}
