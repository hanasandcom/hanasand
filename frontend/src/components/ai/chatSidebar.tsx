'use client'

import { useState } from 'react'
import { GroupChatControls } from './chat/GroupChatControls'
import Link from 'next/link'
import { SquarePen, Archive, PanelLeftClose, Search, SquareArrowOutUpRight } from 'lucide-react'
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
        <aside aria-label='Chat history' className='flex h-full min-h-0 flex-col bg-ui-panel px-2 py-2 text-ui-text'>
            <div className='mb-2 flex items-center gap-1 text-ui-muted [&_button]:rounded-lg [&_button:hover]:bg-ui-raised'>
                {onClose && <button type='button' aria-label='Close chats sidebar' title='Close sidebar' onClick={onClose}
                    className='grid size-8 place-items-center hover:text-ui-text'><PanelLeftClose size={16} /></button>}
                <button type='button' aria-label='Search sessions' title='Search chats' aria-pressed={searchOpen}
                    onClick={() => setSearchOpen(prev => !prev)}
                    className='ml-auto grid size-8 place-items-center hover:text-ui-text aria-pressed:bg-ui-raised'>
                    <Search size={15} />
                </button>
                <Link href='/s' aria-label='Open context' title='Open context'
                    className='grid size-8 place-items-center rounded-lg hover:bg-ui-raised hover:text-ui-text'>
                    <SquareArrowOutUpRight size={15} />
                </Link>
            </div>
            <div className='mb-4 flex items-center'>
                <button type='button' onClick={onNewConversation} aria-label='New chat'
                    className='flex h-9 flex-1 items-center gap-2 rounded-lg px-2 text-[13px] hover:bg-ui-raised'>
                    <SquarePen size={15} /> New chat
                </button>
                {props.authenticated && <GroupChatControls active={allConversations.find(chat => chat.id === activeConversationId)} />}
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

            <div className='mt-auto max-h-[45%] overflow-y-auto pt-2'>
                <button type='button' aria-expanded={showArchived} onClick={() => setShowArchived(prev => !prev)}
                    className='flex min-h-9 w-full items-center gap-2 rounded-lg px-2 text-[13px] text-ui-muted hover:bg-ui-raised'>
                    <Archive size={15} /> Archived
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
