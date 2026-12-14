import { useEffect } from 'react'

export function useAiReconnectSignal(statusNotice: string | null) {
    useEffect(() => {
        const reconnecting = statusNotice === 'Connection lost. Reconnecting…'
        window.dispatchEvent(new CustomEvent('hanasand:ai-reconnecting', { detail: reconnecting }))
        return () => { window.dispatchEvent(new CustomEvent('hanasand:ai-reconnecting', { detail: false })) }
    }, [statusNotice])
}
