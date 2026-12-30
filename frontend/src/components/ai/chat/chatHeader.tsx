'use client'

import { MessageSquarePlus, PanelLeft, PanelRight, PanelRightOpen } from 'lucide-react'
import conversationTitle from '@/utils/ai/conversationTitle'

type ChatHeaderProps = {
    activity?: React.ReactNode
    conversation: AIConversation | null
    showArtifacts: boolean
    latestArtifacts: AIArtifact[]
    showWorkspaceDetails: boolean
    workspaceDetailsOpen: boolean
    onToggleWorkspaceDetails: () => void
    onNewConversation: () => void
    onToggleMobileChats: () => void
    onToggleArtifacts: () => void
}

export function ChatHeader({
    activity, conversation, showWorkspaceDetails, workspaceDetailsOpen, onToggleWorkspaceDetails,
    onNewConversation, onToggleMobileChats, showArtifacts, latestArtifacts, onToggleArtifacts,
}: ChatHeaderProps) {

    return <div className='relative z-10 w-full max-w-full px-3 py-1.5 sm:px-4'>
        <div className='flex min-w-0 items-center justify-between gap-4'>
            <div className='flex min-w-0 items-center gap-2'>
                <button type='button' data-open-chats aria-label='Chats' title='Open chats sidebar' onClick={onToggleMobileChats}
                    className='grid size-9 shrink-0 place-items-center rounded-lg text-ui-muted hover:bg-ui-raised
                        hover:text-ui-text lg:hidden'>
                    <PanelLeft className='size-4' />
                </button>
                <div className='min-w-0'>
                    {conversation?.messages.length ? <h1 className='truncate text-sm font-medium text-ui-text'>{conversationTitle(conversation.title)}</h1> : null}
                </div>
            </div>
            <div className='flex shrink-0 items-center gap-1'>
                {activity}
                <button type='button' aria-label='New chat' title='New chat' onClick={onNewConversation}
                    className='grid size-9 place-items-center rounded-lg text-ui-muted transition-colors hover:bg-ui-raised hover:text-ui-text'>
                    <MessageSquarePlus className='size-4' />
                </button>
                {showWorkspaceDetails ? <button
                    type='button'
                    onClick={onToggleWorkspaceDetails}
                    aria-label={workspaceDetailsOpen ? 'Hide AI tools' : 'Show AI tools'}
                    title={workspaceDetailsOpen ? 'Hide AI tools' : 'Show AI tools'}
                    className={[
                        'grid h-9 w-9 place-items-center rounded-lg transition-colors',
                        workspaceDetailsOpen
                            ? 'bg-ui-primary/10 text-ui-primary'
                            : 'text-ui-muted hover:bg-ui-raised hover:text-ui-text',
                    ].join(' ')}
                >
                    <PanelRight className='h-4 w-4' />
                </button> : null}
                {latestArtifacts.length ? <button type='button' onClick={onToggleArtifacts} className={`inline-flex h-9 items-center gap-2 rounded-lg px-3 text-xs font-semibold transition-colors ${showArtifacts ? 'bg-ui-primary/10 text-ui-primary' : 'text-ui-muted hover:bg-ui-raised hover:text-ui-text'}`}><PanelRightOpen className='h-3.5 w-3.5' />Artifacts</button> : null}
            </div>
        </div>
    </div>
}
