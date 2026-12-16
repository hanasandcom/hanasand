export type AIWorkbenchInitialData = {
    initialConversations: AIConversation[]
    initialRepositories: AIImportedRepo[]
    initialDeployments: AIDeployment[]
    initialReleases: AIRelease[]
    initialDeployQuota: AIDeployQuota | null
    initialOwnershipSummary: AIOwnershipSummary | null
    initialShares: Share[]
    initialRuntimeState: AIRuntimeState | null
    isAuthenticated: boolean
    initialWorkspaceUnavailable?: boolean
    initialWorkspaceLoaded?: boolean
    initialSessionExpired?: boolean
    initialConversationId?: string | null
}
