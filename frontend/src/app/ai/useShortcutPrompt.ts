import { useEffect, useRef } from 'react'
import type useAiWorkbench from '@/components/ai/useAiWorkbench'

export type Shortcut = {
    setup?: boolean
    query: string
    submit: boolean
    fullscreen: boolean
    onSubmitted: () => void
}

// Only the initial search submission waits for a model. Editing it cancels automatic submission.
export function useShortcutPrompt(shortcut: Shortcut | undefined, ai: ReturnType<typeof useAiWorkbench>,
    ready: boolean, send: () => Promise<void>) {
    const initialized = useRef(false)
    const waiting = useRef(false)
    useEffect(() => {
        if (!shortcut || !ai.draftReady || !ai.activeConversation) return
        if (!initialized.current) {
            initialized.current = true
            waiting.current = shortcut.submit
            ai.setComposer(shortcut.query)
            return
        }
        if (!waiting.current) return
        if (ai.composer !== shortcut.query || ai.activeConversation.messages.length) {
            waiting.current = false
        } else if (ready) {
            waiting.current = false
            void send()
        }
    }, [shortcut, ai, ready, send])
}
