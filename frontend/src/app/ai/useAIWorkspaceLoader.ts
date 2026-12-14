import { useEffect } from 'react'

export function useAIWorkspaceLoader({ isAuthenticated, initialWorkspaceLoaded, pathname, router,
    hydrateWorkspace, setChatGPTEnabled, setStatusNotice }: {
    isAuthenticated: boolean
    initialWorkspaceLoaded?: boolean
    pathname: string | null
    router: { replace: (path: string) => void }
    hydrateWorkspace: (workspace: AIWorkspaceBundle, shares: Share[]) => void
    setChatGPTEnabled: (enabled: boolean) => void
    setStatusNotice: (notice: string) => void
}) {
    useEffect(() => {
        if (!isAuthenticated || initialWorkspaceLoaded !== false) return
        const controller = new AbortController()
        void fetch('/api/ai/workspace', { cache: 'no-store', signal: controller.signal })
            .then(async response => {
                if (response.status === 401) {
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
    }, [hydrateWorkspace, initialWorkspaceLoaded, isAuthenticated, pathname, router, setChatGPTEnabled, setStatusNotice])
}
