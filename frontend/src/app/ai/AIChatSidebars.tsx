'use client'

import { PageChatSidebar } from './pageChatSidebar'
import type useAiWorkbench from '@/components/ai/useAiWorkbench'

export function AIChatSidebars({ ai, mobileOpen, onClose, onNewConversation, onSelectConversation, onBranchConversation }: {
    ai: ReturnType<typeof useAiWorkbench>
    mobileOpen: boolean
    onClose: () => void
    onNewConversation: () => void
    onSelectConversation: (id: string) => void
    onBranchConversation: (conversation: AIConversation) => void
}) {
    return <>
        <div className='hidden min-h-0 lg:block'>
            <PageChatSidebar
                ai={ai}
                onNewConversation={onNewConversation}
                onSelectConversation={onSelectConversation}
                onBranchConversation={onBranchConversation}
            />
        </div>
        {mobileOpen ? <div className='absolute inset-0 z-40 lg:hidden'>
            <button type='button' aria-label='Close chats' onClick={onClose} className='absolute inset-0 bg-ui-scrim/60' />
            <div className='absolute inset-y-0 left-0 w-[min(19rem,85vw)] shadow-2xl'>
                <PageChatSidebar
                    ai={ai}
                    onNewConversation={onNewConversation}
                    onSelectConversation={onSelectConversation}
                    onBranchConversation={onBranchConversation}
                />
            </div>
        </div> : null}
    </>
}
