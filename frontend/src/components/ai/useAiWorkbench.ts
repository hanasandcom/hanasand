'use client'

import { useGroupSync } from './workbench/useGroupSync'
import { useCallback } from 'react'
import type { AIWorkbenchInitialData } from './workbench/initialData'
import { useConversationView } from './workbench/useConversationView'
import { useWorkbenchState } from './workbench/useWorkbenchState'
import { runTerminalCommandOnShare as executeTerminalCommand } from './workbench/runTerminalCommand'
import { useRepositoryManagement } from './workbench/useRepositoryManagement'
import { useWorkspaceAttachmentActions } from './workbench/useWorkspaceAttachmentActions'
import { useWorkspaceScaffolding } from './workbench/useWorkspaceScaffolding'
import { useDeploymentActions } from './workbench/useDeploymentActions'
import { useCollaborationActions } from './workbench/useCollaborationActions'
import { useReleaseActions } from './workbench/useReleaseActions'
import { usePromptActions } from './workbench/usePromptActions'
import { useStaleTurnRecovery } from './workbench/useStaleTurnRecovery'
import { useAssistantMessagePersistence } from './workbench/useAssistantMessagePersistence'
import { useAssistantToolExecution } from './workbench/useAssistantToolExecution'
import { useAssistantToolRunner } from './workbench/useAssistantToolRunner'
import { useSocketMessageHandler } from './workbench/useSocketMessageHandler'
import { useWorkbenchConnection } from './workbench/useWorkbenchConnection'
import { useWorkbenchApiAccess } from './workbench/useWorkbenchApiAccess'
import { useWorkbenchPolling } from './workbench/useWorkbenchPolling'
import { useConversationStartup } from './workbench/useConversationStartup'
import { useWorkspaceHydration } from './workbench/useWorkspaceHydration'

export default function useAiWorkbench(initialData: AIWorkbenchInitialData, startFresh = false) {
    const state = useWorkbenchState(initialData)

    const {
        conversationsRef, setConversations, setImportedRepos, setDeployments, setReleases,
        setDeployQuota, setOwnershipSummary, setRuntimeSnapshot, setShares, setWorkspaceLoaded,
    } = state
    const hydrateWorkspace = useCallback((workspace: AIWorkspaceBundle, shares: Share[]) => {
        conversationsRef.current = workspace.conversations
        setConversations(workspace.conversations)
        setImportedRepos(workspace.repositories)
        setDeployments(workspace.deployments)
        setReleases(workspace.releases)
        setDeployQuota(workspace.deployQuota)
        setOwnershipSummary(workspace.ownershipSummary)
        setRuntimeSnapshot(workspace.runtimeState)
        setShares(shares)
        setWorkspaceLoaded(true)
    }, [
        conversationsRef, setConversations, setDeployments, setDeployQuota, setImportedRepos,
        setOwnershipSummary, setReleases, setRuntimeSnapshot, setShares, setWorkspaceLoaded,
    ])


    const markUnauthorized = useWorkbenchApiAccess(state)
    const { createNewConversation } = useConversationStartup(state, startFresh)
    useWorkbenchPolling(state, markUnauthorized)
    useWorkbenchConnection(state)

    const {
        updateLocalConversation, replaceConversation, patchConversation, renameConversation,
        archiveConversation, deleteConversation, persistMessage, filteredConversations,
        archivedConversations, resolvedActiveConversationId, activeConversation,
        selectedRepoFilePath, activeShareTree, selectedShareFileContent,
        selectedShareContent, runtimeState,
    } = useConversationView(state, createNewConversation)
    useGroupSync(activeConversation, state)
    useWorkspaceHydration(state, activeConversation)
    const runTerminalCommandOnShare = useCallback(
        (shareId: string, command: string, timeoutMs?: number) => executeTerminalCommand(state.shares, shareId, command, timeoutMs),
        [state.shares]
    )
    const { attachShare, attachRepo, selectRepoFile, selectShareFile } = useWorkspaceAttachmentActions(state, activeConversation, patchConversation)
    const { importRepo, refreshRepo, revokeRepoCredential } = useRepositoryManagement(state, activeConversation, attachRepo)

    const scaffoldStarter = useWorkspaceScaffolding(state, activeConversation, attachShare, selectShareFile, patchConversation)

    const { startDeployment, activeDeployments, activeReleases } = useDeploymentActions(state, activeConversation)

    const { inviteCollaborator, removeCollaborator } = useCollaborationActions(
        state, activeConversation, resolvedActiveConversationId, replaceConversation, updateLocalConversation
    )

    const rollbackRelease = useReleaseActions(state)

    const {
        setPreferredModel, setModelStrategy, sendPrompt, attachmentProgress, cancelUpload, queuedPrompts,
        moveQueuedPrompt, editQueuedPrompt, deleteQueuedPrompt, sendQueuedPromptNext,
    } = usePromptActions(state, activeConversation, patchConversation, persistMessage)

    const persistAssistantMessageFromEvent = useAssistantMessagePersistence(state, persistMessage)

    const executeAssistantToolMessage = useCallback((conversation: AIConversation, message: AIConversationMessage) => (
        state.executeAssistantToolsRef.current(conversation, message)
    ), [state.executeAssistantToolsRef])

    const { imageBatches, browser } = useSocketMessageHandler(state, persistAssistantMessageFromEvent)

    const stopTurn = useStaleTurnRecovery(state, activeConversation, browser.pages, sendPrompt, persistMessage)
    useAssistantToolExecution(state, persistMessage)
    useAssistantToolRunner(state, scaffoldStarter, runTerminalCommandOnShare)

    return {
        imageBatches, browser, stopTurn,
        updateLocalConversation, persistMessage,
        draftReady: state.conversationDraftRestored && activeConversation?.id === state.pendingConversationDraft?.id,
        activeConversation,
        hydrateWorkspace,
        activeConversationId: resolvedActiveConversationId,
        allConversations: state.conversations,
        activeDeployments,
        archivedConversations,
        archiveConversation,
        attachRepo,
        attachShare,
        clients: state.clients,
        modelAvailability: state.modelAvailability,
        composer: state.composer,
        queuedPrompts,
        moveQueuedPrompt,
        editQueuedPrompt,
        deleteQueuedPrompt,
        sendQueuedPromptNext,
        collaborationError: state.collaborationError,
        collaboratorPending: state.collaboratorPending,
        createNewConversation,
        executeAssistantToolMessage,
        deleteConversation,
        deployments: activeDeployments,
        deployQuota: state.deployQuota,
        ownershipSummary: state.ownershipSummary,
        deployPending: state.deployPending,
        releases: activeReleases,
        rollbackPendingId: state.rollbackPendingId,
        filteredConversations,
        importError: state.importError,
        importInput: state.importInput,
        githubToken: state.githubToken,
        importPending: state.importPending,
        importedRepos: state.importedRepos,
        initialShares: state.shares,
        isConnected: state.isConnected,
        isSessionRecoveryPending: state.isSessionRecoveryPending,
        currentUserId: state.currentUserId,
        participants: state.participants,
        allDeployments: state.deployments,
        availableVmTargets: state.availableVmTargets,
        refreshRepo,
        revokeRepoCredential,
        activeShareTree,
        selectedRepoFilePath,
        selectedShareContent,
        selectedShareFileContent,
        scaffoldStarter,
        startDeployment,
        selectConversation: state.setActiveConversationId,
        selectRepoFile,
        selectShareFile,
        sendPrompt,
        attachmentProgress,
        cancelUpload,
        setComposer: state.setComposer,
        setImportInput: state.setImportInput,
        setGitHubToken: state.setGitHubToken,
        setModelStrategy,
        setPreferredModel,
        setSearch: state.setSearch,
        syncingRepoId: state.syncingRepoId,
        importRepo,
        isAuthenticated: state.isAuthenticated,
        setIsAuthenticated: state.setIsAuthenticated,
        patchConversation,
        renameConversation, replaceConversation,
        inviteCollaborator,
        rollbackRelease,
        removeCollaborator,
        resumeNotice: state.resumeNotice,
        search: state.search,
        statusNotice: state.statusNotice,
        setStatusNotice: state.setStatusNotice,
        runtimeState,
        setResumeNotice: state.setResumeNotice,
    }
}
