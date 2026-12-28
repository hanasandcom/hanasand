import { useCallback, useRef, useState } from 'react'
import { getCookie } from 'hanasand/cookies'
import { useShareWorkspaceState } from './useShareWorkspaceState'
import { clearPendingConversationDraft, readComposerDraft, readPendingConversationDraft, writeComposerDraft, writePendingConversationDraft } from './conversationDraftStorage'
import type { AiToolCall } from './aiToolTypes'
import type { AiMemoryChange } from './aiToolTypes'
import type { AIWorkbenchInitialData } from './initialData'
import { useStoredQueue } from './useStoredQueue'

export function useWorkbenchState({
    initialConversations,
    initialRepositories,
    initialDeployments,
    initialReleases,
    initialDeployQuota,
    initialOwnershipSummary,
    initialShares,
    initialRuntimeState,
    initialWorkspaceUnavailable = false,
    initialWorkspaceLoaded = true,
    isAuthenticated: initialIsAuthenticated,
    initialConversationId = null,
}: AIWorkbenchInitialData) {
    const socketRef = useRef<WebSocket | null>(null)
    const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const shouldReconnectRef = useRef(true)
    const bootstrappedRef = useRef(false)
    const conversationsRef = useRef<AIConversation[]>(initialConversations)
    const createNewConversationRef = useRef<() => Promise<void>>(async () => {})
    const hydrateShareRef = useRef<(shareId: string) => Promise<Share | null>>(async () => null)
    const hydrateShareFileRef = useRef<(rootId: string, filePath: string) => Promise<string | null>>(async () => null)
    const handleSocketMessageRef = useRef<(message: GptSocketMessage) => void>(() => {})
    const originatingTurnIdsRef = useRef(new Set<string>())
    const executeAssistantToolsRef = useRef<(conversation: AIConversation, message: AIConversationMessage) => Promise<void>>(async () => {})
    const continueAfterToolResultsRef = useRef<ContinueAfterToolResults>(async () => {})
    const drainQueuedPromptsRef = useRef<(conversationId: string) => void>(() => {})
    const runToolCallRef = useRef<(
        conversation: AIConversation,
        toolCall: AiToolCall,
        onProgress?: (event: Record<string, unknown>) => void
    ) => Promise<{ projectVm?: string, ok: boolean, message: string, artifacts?: AIArtifact[], memoryChange?: AiMemoryChange }>>(
        async () => ({ ok: false, message: 'Tool unavailable.' })
    )
    const refreshRuntimeRef = useRef<() => Promise<void>>(async () => {})
    const [clients, setClients] = useState<GPT_Client[]>([])
    const [modelAvailability, setModelAvailability] = useState<AIModelAvailability | null>(null)
    const [participants, setParticipants] = useState(initialRuntimeState?.connectedClientCount || 0)
    const [isConnected, setIsConnected] = useState(Boolean(initialRuntimeState?.connectedClientCount))
    const [statusNotice, setStatusNotice] = useState<string | null>(initialWorkspaceUnavailable
        ? 'Chat history is unavailable. Your saved conversations have not been deleted.'
        : null)
    const [isSessionRecoveryPending, setIsSessionRecoveryPending] = useState(false)
    const [isAuthenticated, setIsAuthenticated] = useState(initialIsAuthenticated)
    const [runtimeSnapshot, setRuntimeSnapshot] = useState<AIRuntimeState | null>(initialRuntimeState)
    const [aiApiAvailable, setAiApiAvailable] = useState(isAuthenticated)
    const [conversations, setConversations] = useState<AIConversation[]>(initialConversations)
    const [workspaceLoaded, setWorkspaceLoaded] = useState(initialWorkspaceLoaded)
    const [activeConversationId, setActiveConversationIdState] = useState<string | null>(initialConversationId || initialConversations[0]?.id || null)
    const [composer, setComposer] = useState('')
    const activeConversationIdRef = useRef(activeConversationId)
    const composerRef = useRef(composer)
    const interruptRef = useRef<{ conversationId: string, id: string } | null>(null)
    const pendingConversationDraftRef = useRef<AIConversation | null>(null)
    const [pendingConversationDraft, setPendingConversationDraftState] = useState<AIConversation | null>(null)
    const [conversationDraftRestored, setConversationDraftRestored] = useState(false)
    const setComposerText = useCallback((value: string) => {
        composerRef.current = value
        setComposer(value)
        const conversationId = activeConversationIdRef.current
        writeComposerDraft(conversationId, value)
        if (pendingConversationDraftRef.current?.id === conversationId) {
            const stored = readPendingConversationDraft()
            writePendingConversationDraft({
                conversation: pendingConversationDraftRef.current,
                composer: value,
                guest: stored?.conversation.id === conversationId ? stored.guest !== false : !isAuthenticated,
            })
        }
    }, [isAuthenticated])
    const setActiveConversationId = useCallback((value: React.SetStateAction<string | null>) => {
        const conversationId = typeof value === 'function' ? value(activeConversationIdRef.current) : value
        activeConversationIdRef.current = conversationId
        setActiveConversationIdState(conversationId)
        const pendingDraft = pendingConversationDraftRef.current
        const savedPendingDraft = conversationId && pendingDraft?.id === conversationId
            ? readPendingConversationDraft()
            : null
        setComposerText(savedPendingDraft?.composer ?? readComposerDraft(conversationId))
    }, [setComposerText])
    const setPendingConversationDraft = useCallback((conversation: AIConversation | null) => {
        pendingConversationDraftRef.current = conversation
        setPendingConversationDraftState(conversation)
        if (conversation) {
            const stored = readPendingConversationDraft()
            writePendingConversationDraft({
                conversation,
                composer: stored?.conversation.id === conversation.id ? stored.composer : readComposerDraft(conversation.id),
                guest: stored?.conversation.id === conversation.id ? stored.guest !== false : !isAuthenticated,
            })
        } else {
            clearPendingConversationDraft()
        }
    }, [isAuthenticated])
    const [search, setSearch] = useState('')
    const [importInput, setImportInput] = useState('')
    const [githubToken, setGitHubToken] = useState('')
    const [importError, setImportError] = useState<string | null>(null)
    const [importPending, setImportPending] = useState(false)
    const [collaborationError, setCollaborationError] = useState<string | null>(null)
    const [collaboratorPending, setCollaboratorPending] = useState(false)
    const [syncingRepoId, setSyncingRepoId] = useState<string | null>(null)
    const [importedRepos, setImportedRepos] = useState<AIImportedRepo[]>(initialRepositories)
    const [deployments, setDeployments] = useState<AIDeployment[]>(initialDeployments)
    const [deployPending, setDeployPending] = useState(false)
    const [releases, setReleases] = useState<AIRelease[]>(initialReleases)
    const [deployQuota, setDeployQuota] = useState<AIDeployQuota | null>(initialDeployQuota)
    const [ownershipSummary, setOwnershipSummary] = useState<AIOwnershipSummary | null>(initialOwnershipSummary)
    const [rollbackPendingId, setRollbackPendingId] = useState<string | null>(null)
    const [availableVmTargets, setAvailableVmTargets] = useState<AgentVmTarget[]>([])
    const [resumeNotice, setResumeNotice] = useState<{
        message: string
        conversationId: string | null
        workspaceId: string | null
    } | null>(null)
    const currentUserId = typeof document !== 'undefined' ? getCookie('id') || null : null
    const queue = useStoredQueue(activeConversationId, isAuthenticated ? currentUserId && 'user:' + currentUserId : 'guest', setStatusNotice)
    const shareState = useShareWorkspaceState({ initialShares })

    return {
        socketRef, reconnectTimerRef, shouldReconnectRef, bootstrappedRef, conversationsRef,
        createNewConversationRef, hydrateShareRef, hydrateShareFileRef, handleSocketMessageRef, originatingTurnIdsRef,
        executeAssistantToolsRef, continueAfterToolResultsRef, drainQueuedPromptsRef,
        runToolCallRef, refreshRuntimeRef, clients, setClients, modelAvailability, setModelAvailability,
        participants, setParticipants, isConnected, setIsConnected, statusNotice, setStatusNotice,
        isSessionRecoveryPending, setIsSessionRecoveryPending,
        runtimeSnapshot, setRuntimeSnapshot, aiApiAvailable, setAiApiAvailable, conversations,
        setConversations, activeConversationId, setActiveConversationId, composer, setComposer: setComposerText,
        workspaceLoaded, setWorkspaceLoaded,
        ...queue, activeConversationIdRef,
        interruptRef, pendingConversationDraft, pendingConversationDraftRef, setPendingConversationDraft,
        conversationDraftRestored, setConversationDraftRestored,
        search, setSearch, importInput, setImportInput, githubToken, setGitHubToken, importError,
        setImportError, importPending, setImportPending, collaborationError, setCollaborationError,
        collaboratorPending, setCollaboratorPending, syncingRepoId, setSyncingRepoId, importedRepos,
        setImportedRepos, deployments, setDeployments, deployPending, setDeployPending, releases,
        setReleases, deployQuota, setDeployQuota, ownershipSummary, setOwnershipSummary, rollbackPendingId,
        setRollbackPendingId, availableVmTargets, setAvailableVmTargets, resumeNotice, setResumeNotice,
        currentUserId, isAuthenticated, setIsAuthenticated, initialRuntimeState, initialConversationId,
        initialWorkspaceUnavailable,
        ...shareState,
    }
}

export type WorkbenchState = ReturnType<typeof useWorkbenchState>
type ContinueAfterToolResults = (
    conversationId: string,
    results: Array<{ action: string, ok: boolean, message: string, memoryChange?: AiMemoryChange }>
) => Promise<void>
