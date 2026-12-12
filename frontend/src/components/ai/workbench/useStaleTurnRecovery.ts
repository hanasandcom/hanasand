import { useEffect, useRef } from 'react'
import { findRecoverableStaleTurn } from './staleTurnRecovery'
import type { RecoverableStaleTurn } from './staleTurnRecovery'
import type { WorkbenchState } from './useWorkbenchState'

type SendPrompt = (
    contextMessages: AIConversationMessage[],
    files: FileList | null,
    onSubmitted?: () => void,
    recovery?: RecoverableStaleTurn
) => Promise<void>

export function useStaleTurnRecovery(
    state: WorkbenchState,
    conversation: AIConversation | null,
    sendPrompt: SendPrompt
) {
    const attemptedRef = useRef(new Set<string>())

    useEffect(() => {
        const turn = findRecoverableStaleTurn(conversation)
        const socket = state.socketRef.current
        if (!turn || !socket || socket.readyState !== WebSocket.OPEN || !state.clients.length) return
        if (attemptedRef.current.has(turn.requestId)) return
        attemptedRef.current.add(turn.requestId)
        void sendPrompt(turn.contextMessages, null, undefined, turn)
    }, [conversation, sendPrompt, state.clients.length, state.socketRef])
}
