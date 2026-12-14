'use client'

import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { ArtifactPreviewOverlay, groupArtifacts } from './chat/chatArtifacts'
import { ArtifactSidebar } from './chat/artifactSidebar'
import { ChatComposer } from './chat/chatComposer'
import { ChatHeader } from './chat/chatHeader'
import { ChatTranscript } from './chat/chatTranscript'
import type { ReactNode } from 'react'

type ChatPaneProps = {
    activeConversation: AIConversation | null
    composer: string
    isAuthenticated: boolean
    composerAwaitingResponse: boolean
    isThinking: boolean
    blockedReason: string | null
    modelAvailable: boolean
    participants: number
    readOnly?: boolean
    onComposerChange: (value: string) => void
    onSend: () => void
    provider: 'hanasand' | 'chatgpt'
    canUseChatGPT: boolean
    promptFiles: FileList | null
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
    onToggleMobileChats: () => void
}

export default function ChatPane({
    activeConversation, composer, isAuthenticated, readOnly = false, provider, canUseChatGPT,
    composerAwaitingResponse, isThinking, blockedReason, modelAvailable, promptFiles, promptBusy,
    promptError, requestControls, showWorkspaceDetails, workspaceDetailsOpen,
    onToggleWorkspaceDetails, onToggleMobileChats, onProviderChange, onPromptFilesChange,
    onEditPrompt, onDeletePrompt, onMovePrompt, onComposerChange, onSend,
}: ChatPaneProps) {
    const scrollRef = useRef<HTMLDivElement | null>(null)
    const [showArtifacts, setShowArtifacts] = useState(false)
    const [previewArtifact, setPreviewArtifact] = useState<AIArtifact | null>(null)
    const lastMessage = activeConversation?.messages.at(-1)
    const lastMessageKey = `${lastMessage?.id || 'empty'}:${lastMessage?.content.length || 0}:${lastMessage?.pending ? 'pending' : 'done'}`

    useEffect(() => {
        const container = scrollRef.current
        if (container) container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' })
    }, [isThinking, lastMessageKey])

    const latestArtifacts = activeConversation?.messages.flatMap(message =>
        Array.isArray(message.metadata?.artifacts) ? message.metadata.artifacts as AIArtifact[] : []
    ) || []
    const groupedArtifacts = useMemo(() => groupArtifacts(latestArtifacts), [latestArtifacts])

    return <Fragment>
        <section className='relative flex min-h-0 w-full max-w-full min-w-0 flex-1 flex-col overflow-hidden'>
            <ChatHeader conversation={activeConversation} isThinking={isThinking} showWorkspaceDetails={showWorkspaceDetails} workspaceDetailsOpen={workspaceDetailsOpen} onToggleWorkspaceDetails={onToggleWorkspaceDetails} onToggleMobileChats={onToggleMobileChats} showArtifacts={showArtifacts} latestArtifacts={latestArtifacts} onToggleArtifacts={() => setShowArtifacts(previous => !previous)} />
            <div className={`relative grid min-h-0 w-full max-w-full flex-1 ${showArtifacts ? 'grid-cols-1 xl:grid-cols-[minmax(0,1fr)_22rem]' : 'grid-cols-1'}`}>
                <ChatTranscript
                    conversation={activeConversation}
                    scrollRef={scrollRef}
                    isThinking={isThinking}
                    onEditPrompt={onEditPrompt}
                    onDeletePrompt={onDeletePrompt}
                    onMovePrompt={onMovePrompt}
                    onPreview={setPreviewArtifact}
                />
                {showArtifacts ? <>
                    <div aria-hidden='true' onClick={() => setShowArtifacts(false)} className='absolute inset-0 z-20 bg-ui-scrim/40 xl:hidden' />
                    <ArtifactSidebar groups={groupedArtifacts} onPreview={setPreviewArtifact} onClose={() => setShowArtifacts(false)} />
                </> : null}
            </div>
            <ChatComposer
                value={composer}
                blockedReason={blockedReason}
                modelAvailable={modelAvailable}
                awaitingResponse={composerAwaitingResponse}
                readOnly={readOnly}
                provider={provider}
                canUseChatGPT={canUseChatGPT}
                isAuthenticated={isAuthenticated}
                promptFiles={promptFiles}
                promptBusy={promptBusy}
                promptError={promptError}
                requestControls={requestControls}
                onProviderChange={onProviderChange}
                onPromptFilesChange={onPromptFilesChange}
                onChange={onComposerChange}
                onSend={onSend}
            />
        </section>
        <ArtifactPreviewOverlay artifact={previewArtifact} onClose={() => setPreviewArtifact(null)} />
    </Fragment>
}
