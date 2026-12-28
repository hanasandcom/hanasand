import { useEffect } from 'react'
import { aiClientRequest } from '@/utils/ai/client'
import type { WorkbenchState } from './useWorkbenchState'

export function useGroupSync(chat: AIConversation | null, { setConversations, currentUserId }: WorkbenchState) {
    const id = chat?.isGroup ? chat.id : null
    useEffect(() => {
        if (!id || !currentUserId) return
        const controller = new AbortController()
        const { signal } = controller
        let timer: ReturnType<typeof setTimeout>
        async function refresh() {
            try {
                if (document.hidden) return
                const response = await aiClientRequest('/ai/conversations/' + encodeURIComponent(id!), {
                    signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]), cache: 'no-store',
                })
                if (signal.aborted) return
                if ([403, 404].includes(response.status)) {
                    setConversations(list => list.filter(item => item.id !== id))
                    return
                }
                if (!response.ok) return
                const remote: AIConversation = await response.json()
                if (signal.aborted || remote.id !== id || !Array.isArray(remote.messages)) return
                setConversations(list => list.map(item => {
                    if (item.id !== id) return item
                    const byId = new Map(item.messages.map(message => [message.id, message]))
                    for (const message of remote.messages) {
                        const local = byId.get(message.id)
                        if (local && message.pending && (!local.pending || local.content.length > message.content.length)) continue
                        byId.set(message.id, message)
                    }
                    const messages = [...byId.values()].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
                    return { ...item, collaboration: remote.collaboration, isGroup: remote.isGroup, organizationIds: remote.organizationIds, messages }
                }))
            } catch { /* A transient disconnect leaves the current transcript intact. */ }
            finally {
                if (!signal.aborted) timer = setTimeout(refresh, 2000)
            }
        }
        void refresh()
        return () => { controller.abort(); clearTimeout(timer) }
    }, [id, currentUserId, setConversations])
}
