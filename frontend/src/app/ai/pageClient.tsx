'use client'

import { useEffect, useMemo, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import ChatPane from '@/components/ai/chatPane'
import { ChatGPTQueueControls } from '@/components/ai/chat/chatGPTQueueControls'
import { resolveChatRequestAdapterState } from '@/components/ai/chatRequestAdapterState'
import WorkspacePane from '@/components/ai/workspacePane'
import useAiWorkbench from '@/components/ai/useAiWorkbench'
import type { AIWorkbenchInitialData } from '@/components/ai/workbench/initialData'
import { AIPageNotices } from './AIPageNotices'
import { PageChatSidebar } from './pageChatSidebar'
import { usePromptPortal } from '@/components/ai/workbench/usePromptPortal'
import { useChatGPTToolExecution } from '@/components/ai/workbench/useChatGPTToolExecution'
import { useConversationProvider } from '@/components/ai/workbench/useConversationProvider'
import { branchChatWithProvider } from '@/components/ai/workbench/branchConversation'
import { mergeConversationMessages } from '@/components/ai/workbench/providerSelection'
import { useAiReconnectSignal } from '@/components/ai/workbench/useAiReconnectSignal'

type AIPageMode = 'landing' | 'workspace' | 'compact'

export default function AIPageClient({
    mode = 'landing',
    canUseChatGPT = false,
    ...initialData
}: AIWorkbenchInitialData & {
    mode?: AIPageMode
    canUseChatGPT?: boolean
}) {
    const router = useRouter()
    const pathname = usePathname()
    const ai = useAiWorkbench(initialData)
    const { hydrateWorkspace, isAuthenticated, setStatusNotice } = ai
    const [mobileChatsOpen, setMobileChatsOpen] = useState(false)
    const [chatGPTEnabled, setChatGPTEnabled] = useState(canUseChatGPT)
    const portal = usePromptPortal(chatGPTEnabled, ai.activeConversation)
    const [detailsOpen, setDetailsOpen] = useState(false)
    const showWorkspaceRail = mode !== 'landing'
    const activeConversationId = ai.activeConversation?.id || ''
    const { provider, preferences, setPreferences, changeProvider } = useConversationProvider(activeConversationId)
    const usingChatGPT = chatGPTEnabled && provider === 'chatgpt'
    const visibleConversation = useMemo(() => {
        if (!ai.activeConversation || !portal.chatGPTConversation) return ai.activeConversation
        return {
            ...ai.activeConversation,
            messages: mergeConversationMessages(ai.activeConversation.messages, portal.chatGPTConversation.messages),
        }
    }, [ai.activeConversation, portal.chatGPTConversation])
    const adapterState = resolveChatRequestAdapterState(ai.activeConversation, usingChatGPT, ai.isConnected, ai.clients.length)
    const queuedPrompts = useMemo(() => usingChatGPT
        ? portal.queueOrder.map(item => ({ id: item.id, prompt: item.prompt, attachmentCount: item.files.length }))
        : ai.queuedPrompts.map(item => ({ id: item.id, prompt: item.prompt, attachmentCount: item.files.length })),
    [ai.queuedPrompts, portal.queueOrder, usingChatGPT])
    useAiReconnectSignal(ai.statusNotice)
    useEffect(() => {
        if (!isAuthenticated || initialData.initialWorkspaceLoaded !== false) return
        const controller = new AbortController()
        void fetch('/api/ai/workspace', { cache: 'no-store', signal: controller.signal })
            .then(async response => {
                if (response.status === 401) {
                    const returnPath = pathname || '/ai'
                    router.replace(`/login?path=${encodeURIComponent(returnPath)}&expired=true`)
                    return null
                }
                if (!response.ok) throw new Error('Your workspace could not be loaded yet.')
                return response.json() as Promise<{
                    workspace: AIWorkspaceBundle
                    shares: Share[]
                    canUseChatGPT: boolean
                }>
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
                    authStatus: 'unavailable',
                    conversations: [],
                    repositories: [],
                    deployments: [],
                    releases: [],
                    deployQuota: null,
                    ownershipSummary: null,
                    runtimeState: null,
                }, [])
            })
        return () => controller.abort()
    }, [hydrateWorkspace, initialData.initialWorkspaceLoaded, isAuthenticated, pathname, router, setStatusNotice])
    useChatGPTToolExecution(
        usingChatGPT,
        ai.activeConversation,
        portal.items,
        ai.executeAssistantToolMessage,
        ai.setStatusNotice
    )
    async function sendPrompt() {
        if (usingChatGPT) {
            if (await portal.submit(ai.composer.trim())) ai.setComposer('')
            return
        }
        if (!adapterState.modelAvailable) return
        return ai.sendPrompt(visibleConversation?.messages, portal.files, () => portal.setFiles(null))
    }
    function mutatePrompt(action: 'edit' | 'delete' | 'reorder' | 'prioritize', id: string, extra: Record<string, unknown> = {}) {
        const item = portal.items.find(candidate => candidate.id === id)
        if (item) void portal.mutate(action, item, extra)
    }
    function moveQueuedPrompt(id: string, direction: 'up' | 'down') {
        if (usingChatGPT) mutatePrompt('reorder', id, { direction })
        else ai.moveQueuedPrompt(id, direction)
    }
    function editQueuedPrompt(id: string, prompt: string) {
        if (usingChatGPT) mutatePrompt('edit', id, { prompt })
        else ai.editQueuedPrompt(id, prompt)
    }
    function deleteQueuedPrompt(id: string) {
        if (usingChatGPT) mutatePrompt('delete', id)
        else ai.deleteQueuedPrompt(id)
    }
    function sendQueuedPromptNext(id: string) {
        if (usingChatGPT) mutatePrompt('prioritize', id)
        else ai.sendQueuedPromptNext(id)
    }
    function selectConversation(id: string) {
        ai.selectConversation(id)
        if (mode === 'workspace' && pathname !== `/ai/${id}`) {
            router.push(`/ai/${id}`)
        }
    }
    function selectFromSidebar(id: string) {
        selectConversation(id)
        setMobileChatsOpen(false)
    }
    const branchChat = (conversation: AIConversation) => branchChatWithProvider(
        conversation, provider, preferences, setPreferences, ai.setStatusNotice, (path) => router.push(path),
    )
    const requestControls = usingChatGPT
        ? <ChatGPTQueueControls priority={portal.priority} onPriorityChange={portal.setPriority} onRefresh={portal.refresh} />
        : null
    return (
        <div className='h-full enterprise-console relative w-full overflow-hidden bg-ui-canvas text-ui-text'>
            <div className='flex h-full min-h-0 flex-col'>
                <div className={`grid min-h-0 w-full max-w-full flex-1 grid-cols-[minmax(0,1fr)] overflow-hidden ${showWorkspaceRail ? (detailsOpen ? 'lg:grid-cols-[14rem_minmax(0,1fr)_22rem]' : 'lg:grid-cols-[14rem_minmax(0,1fr)]') : ''}`}>
                    <div className='hidden min-h-0 lg:block'>
                        <PageChatSidebar
                            ai={ai}
                            onNewConversation={() => { void ai.createNewConversation(); setMobileChatsOpen(false) }}
                            onSelectConversation={selectFromSidebar}
                            onBranchConversation={branchChat}
                        />
                    </div>
                    <ChatPane
                        activeConversation={visibleConversation}
                        importedRepos={ai.importedRepos}
                        composer={ai.composer}
                        queuedPrompts={queuedPrompts}
                        isAuthenticated={initialData.isAuthenticated}
                        {...adapterState}
                        participants={ai.participants}
                        provider={provider}
                        canUseChatGPT={canUseChatGPT}
                        promptFiles={portal.files}
                        promptBusy={usingChatGPT && portal.busy}
                        promptError={portal.error}
                        requestControls={requestControls}
                        showWorkspaceDetails={showWorkspaceRail}
                        workspaceDetailsOpen={detailsOpen}
                        onToggleWorkspaceDetails={() => setDetailsOpen(previous => !previous)}
                        onToggleMobileChats={() => setMobileChatsOpen(previous => !previous)}
                        onProviderChange={changeProvider}
                        onPromptFilesChange={portal.setFiles}
                        onEditPrompt={id => { const item = portal.items.find(candidate => candidate.id === id); if (item) portal.edit(item) }}
                        onDeletePrompt={id => mutatePrompt('delete', id)}
                        onMovePrompt={(id, direction) => mutatePrompt('reorder', id, { direction })}
                        onComposerChange={ai.setComposer}
                        onMoveQueuedPrompt={moveQueuedPrompt}
                        onEditQueuedPrompt={editQueuedPrompt}
                        onDeleteQueuedPrompt={deleteQueuedPrompt}
                        onSendQueuedPromptNext={sendQueuedPromptNext}
                        onSend={sendPrompt}
                    />
                    {showWorkspaceRail ? (
                        <>
                            {detailsOpen ? <button
                                type='button'
                                aria-label='Close repository details'
                                onClick={() => setDetailsOpen(false)}
                                className='absolute inset-0 z-30 bg-ui-scrim/60 lg:hidden'
                            /> : null}
                            <div className={[
                                detailsOpen ? '' : 'hidden',
                                'absolute right-0 top-0 z-40 h-fit max-h-[calc(100dvh-5rem)] min-h-0',
                                'w-[min(22rem,100%)] min-w-0 self-start overflow-hidden p-2 shadow-2xl',
                                'lg:relative lg:inset-auto lg:z-auto lg:col-span-1 lg:h-full lg:max-h-none',
                                'lg:w-full lg:p-0 lg:shadow-none',
                            ].join(' ')}>
                                <WorkspacePane
                                    activeConversation={ai.activeConversation}
                                    isAuthenticated={initialData.isAuthenticated}
                                    importedRepos={ai.importedRepos}
                                    importInput={ai.importInput}
                                    githubToken={ai.githubToken}
                                    importError={ai.importError}
                                    importPending={ai.importPending}
                                    collaborationError={ai.collaborationError}
                                    initialShares={ai.initialShares}
                                    syncingRepoId={ai.syncingRepoId}
                                    activeShareTree={ai.activeShareTree}
                                    selectedRepoFilePath={ai.selectedRepoFilePath}
                                    selectedShareFileContent={ai.selectedShareFileContent}
                                    selectedShareContent={ai.selectedShareContent}
                                    deployments={ai.deployments}
                                    releases={ai.releases}
                                    deployQuota={ai.deployQuota}
                                    availableVmTargets={ai.availableVmTargets}
                                    deployPending={ai.deployPending}
                                    collaboratorPending={ai.collaboratorPending}
                                    currentUserId={ai.currentUserId}
                                    rollbackPendingId={ai.rollbackPendingId}
                                    onClose={() => setDetailsOpen(false)}
                                    onAttachRepo={ai.attachRepo}
                                    onAttachShare={ai.attachShare}
                                    onImportInputChange={ai.setImportInput}
                                    onGitHubTokenChange={ai.setGitHubToken}
                                    onImportRepo={ai.importRepo}
                                    onRefreshRepo={ai.refreshRepo}
                                    onRevokeRepoCredential={ai.revokeRepoCredential}
                                    onScaffoldStarter={ai.scaffoldStarter}
                                    onStartDeployment={ai.startDeployment}
                                    onInviteCollaborator={(input) => ai.inviteCollaborator(input.userId, input.role)}
                                    onRollbackRelease={ai.rollbackRelease}
                                    onRemoveCollaborator={ai.removeCollaborator}
                                    onSelectRepoFile={ai.selectRepoFile}
                                    onSelectShareFile={ai.selectShareFile}
                                />
                            </div>
                        </>
                    ) : null}
                </div>
                {mobileChatsOpen ? <div className='absolute inset-0 z-40 lg:hidden'>
                    <button type='button' aria-label='Close chats' onClick={() => setMobileChatsOpen(false)} className='absolute inset-0 bg-ui-scrim/60' />
                    <div className='absolute inset-y-0 left-0 w-[min(19rem,85vw)] shadow-2xl'>
                        <PageChatSidebar
                            ai={ai}
                            onNewConversation={() => { void ai.createNewConversation(); setMobileChatsOpen(false) }}
                            onSelectConversation={selectFromSidebar}
                            onBranchConversation={branchChat}
                            onClose={() => setMobileChatsOpen(false)}
                        />
                    </div>
                </div> : null}

                {usingChatGPT ? null : <AIPageNotices
                    statusNotice={ai.statusNotice}
                    resumeNotice={ai.resumeNotice}
                    onDismissResumeNotice={() => ai.setResumeNotice(null)}
                />}

            </div>
        </div>
    )
}
