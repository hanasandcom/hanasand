import { useEffect } from 'react'
import { refreshClientSession } from '@/utils/auth/refreshClientSession'
import { readPendingConversationDraft } from '@/components/ai/workbench/conversationDraftStorage'

export function useAIWorkspaceLoader({ isAuthenticated, initialWorkspaceLoaded, initialSessionExpired, pathname, router,
    hydrateWorkspace, setChatGPTEnabled, setIsAuthenticated, setStatusNotice }: {
    isAuthenticated: boolean
    initialWorkspaceLoaded?: boolean
    initialSessionExpired?: boolean
    pathname: string | null
    router: { replace: (path: string) => void }
    hydrateWorkspace: (workspace: AIWorkspaceBundle, shares: Share[]) => void
    setChatGPTEnabled: (enabled: boolean) => void
    setIsAuthenticated: (authenticated: boolean) => void
    setStatusNotice: (notice: string) => void
}) {
    useEffect(() => {
        if (!initialSessionExpired || isAuthenticated) return
        const privateDraft = readPendingConversationDraft()?.guest === false
        let cancelled = false
        void refreshClientSession().then(result => {
            if (!cancelled && privateDraft && result === 'expired')
                router.replace(`/login?path=${encodeURIComponent(pathname || '/ai')}&expired=true`)
            if (!cancelled && result === 'refreshed') setIsAuthenticated(true)
        })
        return () => { cancelled = true }
    }, [setIsAuthenticated, initialSessionExpired, isAuthenticated, pathname, router])

    useEffect(() => {
        if (!isAuthenticated || (initialWorkspaceLoaded !== false && !initialSessionExpired)) return
        const controller = new AbortController()
        void fetch('/api/ai/workspace', { cache: 'no-store', signal: controller.signal })
            .then(async response => {
                if (response.status === 401) {
                    const result = await refreshClientSession()
                    if (controller.signal.aborted) return null
                    if (result === 'refreshed')
                        response = await fetch('/api/ai/workspace', { cache: 'no-store', signal: controller.signal })
                    if (result !== 'expired' && !response.ok) throw new Error('Workspace verification unavailable.')
                }
                if (response.status === 401) {
                    if (pathname === '/ai' || pathname === '/ai/window') {
                        setIsAuthenticated(false)
                        setChatGPTEnabled(false)
                        setStatusNotice('')
                        window.dispatchEvent(new Event('hanasand:ai-signin-prompt'))
                        hydrateWorkspace({
                            authStatus: 'unauthenticated', conversations: [], repositories: [],
                            deployments: [], releases: [], deployQuota: null,
                            ownershipSummary: null, runtimeState: null,
                        }, [])
                        return null
                    }
                    router.replace(`/login?path=${encodeURIComponent(pathname || '/ai')}&expired=true`)
                    return null
                }
                if (!response.ok) throw new Error('Your workspace could not be loaded yet.')
                return response.json() as Promise<{ workspace: AIWorkspaceBundle; shares: Share[]; canUseChatGPT: boolean }>
            })
            .then(payload => {
                if (!payload || controller.signal.aborted) return
                hydrateWorkspace(payload.workspace, payload.shares)
                setChatGPTEnabled(payload.canUseChatGPT)
            })
            .catch(() => {
                if (controller.signal.aborted) return
                setStatusNotice('Your workspace is taking longer to load. You can keep chatting while it finishes.')
                hydrateWorkspace({
                    authStatus: 'unavailable', conversations: [], repositories: [], deployments: [], releases: [],
                    deployQuota: null, ownershipSummary: null, runtimeState: null,
                }, [])
            })
        return () => controller.abort()
    }, [hydrateWorkspace, initialSessionExpired, initialWorkspaceLoaded, isAuthenticated, pathname, router,
        setChatGPTEnabled, setIsAuthenticated, setStatusNotice])
}
