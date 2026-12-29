import { useState } from 'react'
import { Check, ChevronDown, Link2, UserRound, UserRoundPlus } from 'lucide-react'
import ErrorNotice from '@/components/error/errorNotice'

export function WorkspaceCollaborationPanel({ activeConversation, currentUserId, collaboratorPending, collaborationError, onInviteCollaborator, onRemoveCollaborator }: { activeConversation: AIConversation | null, currentUserId: string | null, collaboratorPending: boolean, collaborationError: string | null, onInviteCollaborator: (input: { userId: string, role: 'reviewer' | 'editor' }) => void | Promise<void>, onRemoveCollaborator: (userId: string) => void | Promise<void> }) {
    const [collaboratorUserId, setCollaboratorUserId] = useState('')
    const [collaboratorRole, setCollaboratorRole] = useState<'reviewer' | 'editor'>('editor')
    const [copyState, setCopyState] = useState('')
    const access = activeConversation?.collaboration
    const people = access?.collaborators || []
    const userId = collaboratorUserId.trim()
    const full = access && access.remainingSeats <= 0 && !people.some(person => person.userId === userId)
    const owner = access?.role === 'owner' ? 'You' : activeConversation?.ownerId
    async function copyLink() {
        if (!activeConversation) return
        try {
            await navigator.clipboard.writeText(new URL('/ai/' + activeConversation.id, window.location.origin).href)
            setCopyState('Copied')
        } catch { setCopyState('Copy failed') }
        window.setTimeout(() => setCopyState(''), 2200)
    }
    return <section aria-label='Chat access' className='min-w-0 space-y-3'>
        <div className='flex items-center justify-between gap-2'>
            <h3 className='text-sm font-medium text-ui-text'>People with access</h3>
            {activeConversation && <button type='button' onClick={copyLink} aria-live='polite' title='Copy chat link'
                className='flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1.5 text-xs text-ui-muted hover:bg-ui-panel hover:text-ui-text'>
                {copyState === 'Copied' ? <Check size={14} /> : <Link2 size={14} />}{copyState || 'Copy link'}
            </button>}
        </div>
        {access?.canInvite && <form className='space-y-2' onSubmit={event => {
            event.preventDefault()
            if (userId && !collaboratorPending && !full) void onInviteCollaborator({ userId, role: collaboratorRole })
        }}>
            <div className='flex min-w-0 items-center rounded-lg border border-ui-border bg-ui-panel focus-within:border-ui-primary'>
                <input id='collaborator-user-id' aria-label='Collaborator user ID' value={collaboratorUserId}
                    onChange={event => setCollaboratorUserId(event.target.value)} placeholder='User ID'
                    className='h-10 min-w-0 flex-1 bg-transparent px-3 text-sm text-ui-text outline-none placeholder:text-ui-muted' />
                <div className='relative shrink-0 border-l border-ui-border'>
                    <select aria-label='Collaborator role' value={collaboratorRole}
                        onChange={event => setCollaboratorRole(event.target.value === 'reviewer' ? 'reviewer' : 'editor')}
                        className='block w-24 appearance-none rounded bg-ui-panel py-1 pl-3 pr-6 text-xs text-ui-text'>
                        <option value='editor'>Editor</option>
                        <option value='reviewer'>Reviewer</option>
                    </select>
                    <ChevronDown aria-hidden className='pointer-events-none absolute right-2 top-1/2 size-3.5 -translate-y-1/2 text-ui-muted' />
                </div>
            </div>
            <div className='flex items-center justify-between gap-2'>
                <span className='text-xs text-ui-muted'>{access.seatCount}/{access.seatLimit} seats used</span>
                <button type='submit' disabled={!userId || collaboratorPending || full} aria-label='Invite collaborator'
                    className='inline-flex h-8 items-center gap-1.5 rounded-lg bg-ui-primary px-3 text-xs font-medium text-ui-on-primary hover:opacity-90 disabled:opacity-50'>
                    <UserRoundPlus size={14} />{collaboratorPending ? 'Inviting…' : 'Invite'}
                </button>
            </div>
        </form>}
        <ul className='divide-y divide-ui-border/60 border-t border-ui-border/60 text-xs text-ui-muted'>
            {owner && <li className='flex items-center gap-2 py-3'>
                <UserRound size={15} className='shrink-0' /><span className='min-w-0 flex-1 truncate text-ui-text' title={owner}>{owner}</span>Owner
            </li>}
            {people.map(person => <li key={person.userId} className='flex items-center gap-2 py-3'>
                <UserRound size={15} className='shrink-0' />
                <span className='min-w-0 flex-1 truncate text-ui-text' title={person.userId}>{person.userId === currentUserId ? 'You' : person.name || person.userId}</span>
                <span className='capitalize'>{person.role}</span>
                {(access?.canInvite || person.userId === currentUserId) && <button type='button'
                    onClick={() => void onRemoveCollaborator(person.userId)} disabled={collaboratorPending}
                    className='rounded-md p-1 hover:text-ui-danger disabled:opacity-60'>
                    {person.userId === currentUserId ? 'Leave' : 'Remove'}
                </button>}
            </li>)}
        </ul>
        {!access && <p className='text-xs text-ui-muted'>Sharing is unavailable for this chat.</p>}
        {collaborationError && <ErrorNotice compact message={collaborationError} />}
    </section>
}
