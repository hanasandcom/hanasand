'use client'
import { useShortcutPrompt, type Shortcut } from './useShortcutPrompt'
import { BrowserDock, FloatingChat } from '@/components/ai/browserDock'
import { useMemo, useState } from 'react'
import {useWebDraft} from '@/components/ai/workbench/webDraft'
import { usePathname, useRouter } from 'next/navigation'
import { withImageSlots } from '@/components/ai/workbench/imageSlots'
import ChatPane from '@/components/ai/chatPane'
import { persistProjectStartupTiming } from '@/components/ai/projectStartupTimingPersistence'
import { ChatGPTQueueControls } from '@/components/ai/chat/chatGPTQueueControls'
import { resolveChatRequestAdapterStateForRuntime } from '@/components/ai/chatRequestAdapterState'
import WorkspacePane from '@/components/ai/workspacePane'
import useAiWorkbench from '@/components/ai/useAiWorkbench'
import type { AIWorkbenchInitialData } from '@/components/ai/workbench/initialData'
import { AIPageNotices } from './AIPageNotices'
import { PageChatSidebar } from './pageChatSidebar'
import { usePromptPortal } from '@/components/ai/workbench/usePromptPortal'
import { useChatGPTToolExecution } from '@/components/ai/workbench/useChatGPTToolExecution'
import { useConversationProvider } from '@/components/ai/workbench/useConversationProvider'
import { mergeConversationMessages } from '@/components/ai/workbench/providerSelection'
import { useAIWorkspaceLoader } from './useAIWorkspaceLoader'
import { useAIPageQueueActions } from './useAIPageQueueActions'
import { useAIPageNavigation } from './useAIPageNavigation'
type AIPageMode = 'landing' | 'workspace' | 'compact'
export default function AIPageClient({
    mode = 'landing', canUseChatGPT = false, shortcut, ...initialData
}: AIWorkbenchInitialData & {
    shortcut?: Shortcut, mode?: AIPageMode
    canUseChatGPT?: boolean
}) {
    const router = useRouter(), pathname = usePathname()
    const ai = useAiWorkbench(initialData, Boolean(shortcut))
    const { hydrateWorkspace, isAuthenticated, setIsAuthenticated, setStatusNotice } = ai
    const newChat = () => { void ai.createNewConversation(); setMobileChatsOpen(false) }
    const [detailsOpen, setDetailsOpen] = useState(false), [mobileChatsOpen, setMobileChatsOpen] = useState(false), [chatGPTEnabled, setChatGPTEnabled] = useState(canUseChatGPT)
    const sharedPortal = usePromptPortal(chatGPTEnabled, ai.activeConversation)
    const [collapsed, collapse] = useState(false)
    const showWorkspaceRail = mode !== 'landing' && (!shortcut || shortcut.fullscreen)
    const activeConversationId = ai.activeConversation?.id || ''
    const { provider, preferences, setPreferences, changeProvider } = useConversationProvider(activeConversationId)
    const draft=useWebDraft(isAuthenticated && !shortcut ? ai.currentUserId : null, ai.draftReady?'new':activeConversationId,ai.setComposer,sharedPortal.setFiles)
    const portal = {...sharedPortal,setFiles:(files: FileList | null)=>{sharedPortal.setFiles(files);draft.edit(ai.composer,Array.from(files||[]))}}
    const usingChatGPT = chatGPTEnabled && provider === 'chatgpt'
    const visibleConversation = useMemo(() => {
        if (!ai.activeConversation || !portal.chatGPTConversation) return ai.activeConversation
        return {
            ...ai.activeConversation,
            messages: mergeConversationMessages(ai.activeConversation.messages, portal.chatGPTConversation.messages),
        }
    }, [ai.activeConversation, portal.chatGPTConversation])
    const adapterState = resolveChatRequestAdapterStateForRuntime(ai.activeConversation, usingChatGPT, ai)
    const queuedPrompts = useMemo(() => usingChatGPT
        ? portal.queueOrder.map(item => ({ id: item.id, prompt: item.prompt, attachmentCount: item.files.length }))
        : ai.queuedPrompts.filter(item => !visibleConversation?.messages.some(message => message.id === item.id))
            .map(item => ({ id: item.id, prompt: item.prompt, attachmentCount: item.files.length })),
    [ai.queuedPrompts, portal.queueOrder, usingChatGPT, visibleConversation])
    useAIWorkspaceLoader({
        isAuthenticated, initialWorkspaceLoaded: initialData.initialWorkspaceLoaded,
        initialSessionExpired: initialData.initialSessionExpired, pathname, router,
        hydrateWorkspace, setChatGPTEnabled, setIsAuthenticated, setStatusNotice,
    })
    useChatGPTToolExecution(usingChatGPT, ai.activeConversation, portal.items,
        ai.executeAssistantToolMessage, ai.setStatusNotice)
    async function sendPrompt() {
        if (usingChatGPT) {
            if (await portal.submit(ai.composer.trim())) { draft.edit('',[]); ai.setComposer(''); shortcut?.onSubmitted() }
            return
        }
        if (adapterState.readOnly) return
        return ai.sendPrompt(visibleConversation?.messages, portal.files, () => { draft.edit('',[]); sharedPortal.setFiles(null); shortcut?.onSubmitted() })
    }
    useShortcutPrompt(shortcut, ai, adapterState.modelAvailable && !adapterState.blockedReason, sendPrompt)
    const queueActions = useAIPageQueueActions(ai, portal, usingChatGPT)
    const { selectFromSidebar, branchChat } = useAIPageNavigation(
        ai, mode, pathname, router, { provider, preferences, setPreferences, changeProvider },
        () => setMobileChatsOpen(false),
    )
    const requestControls = usingChatGPT
        ? <ChatGPTQueueControls priority={portal.priority} onPriorityChange={portal.setPriority} onRefresh={portal.refresh} />
        : null
    return (
        <div className='h-full enterprise-console relative w-full overflow-hidden bg-ui-canvas text-ui-text'>
            <div className='flex h-full min-h-0 flex-col'>
                {usingChatGPT ? null : <AIPageNotices
                    statusNotice={ai.statusNotice || draft.warning}
                    resumeNotice={ai.resumeNotice}
                    onDismissResumeNotice={() => ai.setResumeNotice(null)}
                />}
                <BrowserDock enabled={showWorkspaceRail} open={detailsOpen} setOpen={setDetailsOpen} tab={ai.browser?.pages.filter(p=>p.live && p.conversationId===activeConversationId).at(-1)?.browserId}>
                    <div data-collapsed={collapsed} className={showWorkspaceRail ? 'hidden min-h-0 overflow-hidden lg:block' : 'hidden'}
                        inert={collapsed}>
                        <PageChatSidebar
                            ai={ai} onClose={() => collapse(true)}
                            onNewConversation={newChat} onSelectConversation={selectFromSidebar} onBranchConversation={branchChat}
                        />
                    </div>
                    <FloatingChat title={visibleConversation?.title}><ChatPane setup={shortcut?.setup} onNewConversation={newChat} browser={usingChatGPT ? undefined : ai.browser}
                        activeConversation={withImageSlots(visibleConversation, ai.imageBatches)}
                        onProjectStartupTiming={(messageId, timing) => persistProjectStartupTiming(
                            ai.activeConversation, messageId, timing, ai.updateLocalConversation, ai.persistMessage)}
                        importedRepos={ai.importedRepos} composer={ai.composer}
                        queuedPrompts={queuedPrompts}
                        isAuthenticated={ai.isAuthenticated}
                        {...adapterState}
                        participants={ai.participants} provider={provider} canUseChatGPT={canUseChatGPT}
                        promptFiles={portal.files} promptBusy={usingChatGPT && portal.busy}
                        attachmentProgress={usingChatGPT ? null : ai.attachmentProgress} promptError={portal.error}
                        onCancelUpload={usingChatGPT ? undefined : ai.cancelUpload} requestControls={requestControls}
                        showWorkspaceDetails={showWorkspaceRail} workspaceDetailsOpen={detailsOpen} onToggleWorkspaceDetails={() => setDetailsOpen(previous => !previous)}
                        onToggleMobileChats={() => matchMedia('(min-width:1024px)').matches
                            ? collapse(false) : setMobileChatsOpen(previous => !previous)}
                        onProviderChange={changeProvider}
                        onPromptFilesChange={portal.setFiles}
                        onEditPrompt={id => { const item = portal.items.find(candidate => candidate.id === id); if (item) portal.edit(item) }}
                        onDeletePrompt={id => queueActions.mutate('delete', id)}
                        onMovePrompt={(id, direction) => queueActions.mutate('reorder', id, { direction })}
                        onComposerChange={text=>{ai.setComposer(text);draft.edit(text,Array.from(portal.files||[]))}}
                        onMoveQueuedPrompt={queueActions.move}
                        onEditQueuedPrompt={queueActions.edit}
                        onDeleteQueuedPrompt={queueActions.remove}
                        onStop={ai.stopTurn}
                        onSendQueuedPromptNext={queueActions.sendNext}
                        onSend={sendPrompt}
                        onRetry={usingChatGPT ? undefined : prompt =>
                            ai.sendPrompt(visibleConversation?.messages, null, undefined, undefined, { id: crypto.randomUUID(), files: [], prompt })}
                        agentSend={usingChatGPT ? undefined : (history, prompt, files, agentThread, done) =>
                            ai.sendPrompt(history, null, done, undefined, { id: crypto.randomUUID(), files, prompt, agentThread })}
                    /></FloatingChat>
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
                                <WorkspacePane browser={ai.browser} visible={detailsOpen}
                                    activeConversation={ai.activeConversation}
                                    isAuthenticated={ai.isAuthenticated}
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
                </BrowserDock>
                {mobileChatsOpen ? <div className='absolute inset-0 z-40 lg:hidden'>
                    <button type='button' aria-label='Close chats' onClick={() => setMobileChatsOpen(false)} className='absolute inset-0 bg-ui-scrim/60' />
                    <div className='absolute inset-y-0 left-0 w-[min(19rem,85vw)] shadow-2xl'>
                        <PageChatSidebar
                            ai={ai}
                            onNewConversation={newChat} onSelectConversation={selectFromSidebar} onBranchConversation={branchChat}
                            onClose={() => setMobileChatsOpen(false)}
                        />
                    </div>
                </div> : null}
            </div>
        </div>
    )
}
