'use client'

import { useState } from 'react'
import { GroupChatControls } from './chat/GroupChatControls'
import Link from 'next/link'
import { MessageSquarePlus, PanelLeftClose, Search, SquareArrowOutUpRight } from 'lucide-react'
import { ConversationList } from './chat/chatConversationList'

type ChatSidebarProps = {
    authenticated?: boolean
    activeConversationId: string | null
    archivedConversations: AIConversation[]
    conversations: AIConversation[]
    allConversations: AIConversation[]
    repositories: AIImportedRepo[]
    search: string
    setSearch: (value: string) => void
    onArchiveConversation: (id: string, archived: boolean) => void
    onDeleteConversation: (id: string) => void
    onNewConversation: () => void
    onRenameConversation: (id: string, title: string) => void
    onSelectConversation: (id: string) => void
    onPatchConversation: (id: string, patch: Partial<AIConversation>) => void
    onBranchConversation: (conversation: AIConversation) => void
    setStatusNotice: (notice: string | null) => void
    onClose?: () => void
}

export default function ChatSidebar(props: ChatSidebarProps) {
    const {
        activeConversationId,
        archivedConversations,
        conversations,
        allConversations,
        repositories,
        search,
        setSearch,
        onArchiveConversation,
        onDeleteConversation,
        onNewConversation,
        onRenameConversation,
        onSelectConversation,
        onPatchConversation,
        onBranchConversation,
        setStatusNotice,
        onClose,
    } = props
    const [showArchived, setShowArchived] = useState(false)
    const [searchOpen, setSearchOpen] = useState(false)
    return (
        <aside className='flex h-full min-h-0 flex-col border-r border-ui-border bg-ui-panel p-4 text-ui-text'>
            <div className='@container flex items-center justify-between gap-0.5 pb-3'>
                <button type='button' onClick={onNewConversation} aria-label='New chat' title='New chat' className='inline-flex h-8 min-w-7 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg bg-transparent px-1 text-sm font-semibold text-ui-text transition-colors hover:bg-ui-raised'>
                    <MessageSquarePlus className='h-4 w-4' />
                    <span className='hidden @[272px]:inline'>New chat</span>
                </button>
                {props.authenticated && <GroupChatControls active={allConversations.find(chat => chat.id === activeConversationId)} />}
                <div className='flex items-center'>
                    <button type='button' aria-label='Search sessions' aria-pressed={searchOpen} onClick={() => setSearchOpen((prev) => !prev)} className={`grid size-7 place-items-center @[238px]:size-8 rounded-lg transition-colors hover:bg-ui-raised hover:text-ui-text ${searchOpen ? 'bg-ui-primary/10 text-ui-primary' : 'text-ui-muted'}`}>
                        <Search className='h-4 w-4' />
                    </button>
                    <Link href='/s' aria-label='Open context' className='grid size-7 place-items-center @[238px]:size-8 rounded-lg text-ui-muted transition-colors hover:bg-ui-raised hover:text-ui-text'>
                        <SquareArrowOutUpRight className='h-4 w-4' />
                    </Link>
                    {onClose ? <button
                        type='button'
                        aria-label='Close chats sidebar'
                        title='Close sidebar'
                        onClick={onClose}
                        className={[
                            'grid size-7 place-items-center @[238px]:size-8 rounded-lg',
                            'text-ui-muted transition-colors hover:bg-ui-raised hover:text-ui-text',
                        ].join(' ')}
                    ><PanelLeftClose className='h-4 w-4' /></button> : null}
                </div>
            </div>

            {searchOpen ? (
                <label className='relative mb-3 block'>
                    <Search className='pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ui-muted' />
                    <input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder='Search sessions'
                        className='w-full rounded-lg border border-ui-border bg-ui-raised py-2.5 pl-10 pr-3 text-sm text-ui-text outline-none placeholder:text-ui-muted focus:border-ui-primary focus:ring-4 focus:ring-ui-primary/15'
                    />
                </label>
            ) : null}

            <div className='mb-2 px-1 text-xs font-medium text-ui-muted'>
                Chats
            </div>

            <ConversationList
                conversations={conversations}
                allConversations={allConversations}
                repositories={repositories}
                activeConversationId={activeConversationId}
                onArchiveConversation={onArchiveConversation}
                onDeleteConversation={onDeleteConversation}
                onRenameConversation={onRenameConversation}
                onSelectConversation={onSelectConversation}
                onPatchConversation={onPatchConversation}
                onBranchConversation={onBranchConversation}
                setStatusNotice={setStatusNotice}
            />

            <div className='mt-5 border-t border-ui-border pt-4'>
                <button type='button' onClick={() => setShowArchived((prev) => !prev)} className='flex min-h-8 w-full items-center justify-between rounded-lg px-1 text-[11px] font-semibold uppercase text-ui-muted transition-colors hover:bg-ui-raised hover:text-ui-text'>
                    <span>Archived</span>
                </button>
                {showArchived ? (
                    <div className='mt-3'>
                        <ConversationList
                            conversations={archivedConversations}
                            allConversations={allConversations}
                            repositories={repositories}
                            activeConversationId={activeConversationId}
                            onArchiveConversation={onArchiveConversation}
                            onDeleteConversation={onDeleteConversation}
                            onRenameConversation={onRenameConversation}
                            onSelectConversation={onSelectConversation}
                            onPatchConversation={onPatchConversation}
                            onBranchConversation={onBranchConversation}
                            setStatusNotice={setStatusNotice}
                            archived
                        />
                    </div>
                ) : null}
            </div>
        </aside>
    )
}
