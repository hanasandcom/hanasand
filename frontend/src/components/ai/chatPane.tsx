'use client'

import { useStudio } from './chat/useStudio'
import ContextReview from './assistant/contextReview'
import LiveActivity from './chat/liveActivity'
import { BrowserApproval } from './chat/browserControls'

import { Fragment, useMemo, useRef, useState } from 'react'
import { ArtifactPreviewOverlay, groupArtifacts } from './chat/chatArtifacts'
import { ArtifactSidebar } from './chat/artifactSidebar'
import { ChatComposer } from './chat/chatComposer'
import { ChatHeader } from './chat/chatHeader'
import { JumpToLatest } from './chat/jumpToLatest'
import { ChatTranscript } from './chat/chatTranscript'
import type { ReactNode } from 'react'
import type { AttachmentProgressState } from './workbench/attachmentReaders'
import type { QueuedPromptDisplay } from './workbench/promptQueue'

type ChatPaneProps = {
    setup?: boolean
    browser?: import('./workbench/liveBrowser').LiveBrowser
    activeConversation: AIConversation | null
    importedRepos: AIImportedRepo[]
    composer: string
    queuedPrompts: QueuedPromptDisplay[]
    isAuthenticated: boolean
    onStop?: () => void
    composerAwaitingResponse: boolean
    isThinking: boolean
    blockedReason: string | null
    modelAvailable: boolean
    modelAvailability?: AIModelAvailability | null
    participants: number
    readOnly?: boolean
    onComposerChange: (value: string) => void
    onMoveQueuedPrompt: (id: string, direction: 'up' | 'down') => void
    onEditQueuedPrompt: (id: string, prompt: string) => void
    onDeleteQueuedPrompt: (id: string) => void
    onSendQueuedPromptNext: (id: string) => void
    agentSend?: import('./chat/agentFollowup').AgentSend
    onRetry?: (prompt: string) => void
    onSend: () => void
    provider: 'hanasand' | 'chatgpt'
    canUseChatGPT: boolean
    promptFiles: FileList | null
    attachmentProgress?: AttachmentProgressState | null
    onCancelUpload?: () => void
    promptBusy: boolean
    promptError: string
    onProviderChange: (value: 'hanasand' | 'chatgpt') => void
    onPromptFilesChange: (files: FileList | null) => void
    requestControls?: ReactNode
    onEditPrompt: (id: string) => void
    onDeletePrompt: (id: string) => void
    onMovePrompt: (id: string, direction: 'up' | 'down') => void
    showWorkspaceDetails: boolean
    workspaceDetailsOpen: boolean
    onToggleWorkspaceDetails: () => void
    onNewConversation: () => void
    onToggleMobileChats: () => void
    onProjectStartupTiming?: (messageId: string, timing: import('@/components/vms/consoleStartupTiming').ProjectStartupTiming) => void
}

export default function ChatPane({
    setup, browser, activeConversation, importedRepos, composer, queuedPrompts, isAuthenticated, readOnly = false, provider, canUseChatGPT,
    onStop, composerAwaitingResponse, isThinking, blockedReason, modelAvailable, modelAvailability, promptFiles, promptBusy,
    promptError, attachmentProgress, onCancelUpload, requestControls, showWorkspaceDetails, workspaceDetailsOpen,
    onToggleWorkspaceDetails, onNewConversation, onToggleMobileChats, onProviderChange, onPromptFilesChange,
    onEditPrompt, onDeletePrompt, onMovePrompt, onComposerChange, onSend, onRetry, agentSend,
    onMoveQueuedPrompt, onEditQueuedPrompt, onDeleteQueuedPrompt, onSendQueuedPromptNext, onProjectStartupTiming,
}: ChatPaneProps) {
    const scrollRef = useRef<HTMLDivElement | null>(null)
    const [showArtifacts, setShowArtifacts] = useState(false)
    const [previewArtifact, setPreviewArtifact] = useState<AIArtifact | null>(null)
    const latestArtifacts = activeConversation?.messages.flatMap(message =>
        Array.isArray(message.metadata?.artifacts) ? message.metadata.artifacts as AIArtifact[] : []
    ).filter(item => ['screenshot', 'link', 'file', 'diff'].includes(item.kind)) || []
    const groupedArtifacts = useMemo(() => groupArtifacts(latestArtifacts), [latestArtifacts])

    const studio = useStudio(activeConversation, onComposerChange)
    return studio.wrap(<Fragment>
        <section className='relative flex min-h-0 w-full max-w-full min-w-0 flex-1 flex-col overflow-hidden'>
            {!setup && <ChatHeader
                activity={isAuthenticated && !readOnly && browser && activeConversation && <LiveActivity
                    key={activeConversation.id} browser={browser} conversation={activeConversation} thinking={isThinking}/>}
                conversation={activeConversation}
                showWorkspaceDetails={showWorkspaceDetails}
                workspaceDetailsOpen={workspaceDetailsOpen}
                onToggleWorkspaceDetails={onToggleWorkspaceDetails}
                onNewConversation={onNewConversation}
                onToggleMobileChats={onToggleMobileChats}
                showArtifacts={showArtifacts}
                latestArtifacts={latestArtifacts}
                onToggleArtifacts={() => setShowArtifacts(previous => !previous)}
            />}
            {!readOnly && <ContextReview draft={composer} onEdit={onComposerChange}/>}
            {(!setup || !!activeConversation?.messages.length) && <div className={`relative grid min-h-0 w-full max-w-full flex-1 ${showArtifacts ? 'grid-cols-1 xl:grid-cols-[minmax(0,1fr)_22rem]' : 'grid-cols-1'}`}>
                <div className='relative grid min-h-0 min-w-0'>
                    <ChatTranscript openStudio={readOnly ? undefined : studio.open}
                         setup={setup && !studio.visible} onRetry={readOnly ? undefined : onRetry} browser={browser} stopAgent={onStop}
                        agentSend={isAuthenticated && !readOnly ? agentSend : undefined}
                        conversation={activeConversation}
                        scrollRef={scrollRef}
                        isThinking={isThinking}
                        suggestions={buildSuggestions(importedRepos)}
                        onSelectSuggestion={(suggestion) => onComposerChange(suggestion)}
                        onEditPrompt={onEditPrompt}
                        onDeletePrompt={onDeletePrompt}
                        onMovePrompt={onMovePrompt}
                        onPreview={setPreviewArtifact}
                        onProjectStartupTiming={onProjectStartupTiming}
                    />
                    <JumpToLatest container={scrollRef} conversationId={activeConversation?.id} />
                </div>
                {showArtifacts ? <>
                    <div aria-hidden='true' onClick={() => setShowArtifacts(false)} className='absolute inset-0 z-20 bg-ui-scrim/40 xl:hidden' />
                    <ArtifactSidebar groups={groupedArtifacts} onPreview={setPreviewArtifact} onClose={() => setShowArtifacts(false)} />
                </> : null}
            </div>}
            {browser && browser.pages.filter(page => page.conversationId === activeConversation?.id && page.live && page.approval)
                .map(page => <div key={page.approval?.id} className='mx-auto w-full max-w-4xl px-4'>
                    <BrowserApproval page={page} send={browser.send} />
                </div>)}
            <ChatComposer setup={setup && !studio.visible}
                value={composer}
                blockedReason={blockedReason}
                modelAvailable={modelAvailable}
                modelAvailability={modelAvailability}
                onStop={onStop}
                awaitingResponse={composerAwaitingResponse}
                readOnly={readOnly}
                provider={provider}
                canUseChatGPT={canUseChatGPT}
                isAuthenticated={isAuthenticated}
                promptFiles={promptFiles}
                attachmentProgress={attachmentProgress}
                onCancelUpload={onCancelUpload}
                queuedPrompts={queuedPrompts}
                promptBusy={promptBusy}
                promptError={promptError}
                requestControls={requestControls}
                onProviderChange={onProviderChange}
                onPromptFilesChange={onPromptFilesChange}
                onChange={onComposerChange}
                onSend={onSend}
                onMoveQueuedPrompt={onMoveQueuedPrompt}
                onEditQueuedPrompt={onEditQueuedPrompt}
                onDeleteQueuedPrompt={onDeleteQueuedPrompt}
                onSendQueuedPromptNext={onSendQueuedPromptNext}
            />
        </section>
        <ArtifactPreviewOverlay artifact={previewArtifact} onClose={() => setPreviewArtifact(null)} />
    </Fragment>)
}

function buildSuggestions(repositories: AIImportedRepo[]) {
    const hasHanasand = repositories.some((repository) => /(^|[/-])hanasand([/-]|$)/i.test(repository.fullName)
        || repository.name.toLowerCase() === 'hanasand')
    if (hasHanasand) return ['Ask about cybersecurity', 'Ask about Threat Intelligence', 'Redeploy Hanasand']
    if (repositories.length) return [`Review ${repositories[0].name}`, 'Ask about cybersecurity', 'Ask about Threat Intelligence']
    return ['Ask about cybersecurity', 'Ask about Threat Intelligence']
}
