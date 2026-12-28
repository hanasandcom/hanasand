'use client'

import { useRef, useState } from 'react'
import { LockKeyhole, MessageSquarePlus, Share2, UsersRound, X } from 'lucide-react'
import { useWorkspace } from '@/components/organizations/workspaceProvider'
import { aiClientRequest } from '@/utils/ai/client'

export function GroupChatControls({ active }: { active?: AIConversation }) {
    const { organizations, organizationId } = useWorkspace()
    const dialog = useRef<HTMLDialogElement>(null)
    const [target, setTarget] = useState<AIConversation>()
    const [selected, setSelected] = useState<string[]>([])
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const choices = organizations.filter(org => org.lifecycleStatus === 'active' && ['owner', 'admin', 'content'].includes(org.role || ''))
    function open(chat?: AIConversation) {
        setTarget(chat)
        setSelected(chat?.organizationIds || [])
        setError('')
        dialog.current?.showModal()
    }

    const current = choices.find(org => org.id === organizationId)
    const toggleLabel = active?.isGroup ? 'Make personal and remove shared access' : current ? 'Share chat history with ' + current.name : 'Choose group'
    async function save(title: string, chat = target, organizationIds = selected, personal = false) {
        if (busy) return
        setBusy(true)
        setError('')
        try {
            const path = chat ? '/ai/conversations/' + encodeURIComponent(chat.id) + '/groups' : '/ai/conversations/groups'
            const response = await aiClientRequest(path, {
                method: chat ? 'PUT' : 'POST',
                body: JSON.stringify({ title, organizationIds, personal }),
            })
            const result = await response.json()
            if (!response.ok || !result.id) throw new Error(result.error || 'Unable to save group.')
            window.location.assign('/ai/' + encodeURIComponent(result.id))
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Unable to save group.')
            setBusy(false)
        }
    }

    return <div className='mb-3 flex items-center justify-between text-sm text-ui-muted'>
        <button aria-label='New group' title='New group' className='flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-ui-raised' onClick={() => open()}>
            <MessageSquarePlus className='size-4' />
        </button>
        {active?.collaboration?.canInvite && <button aria-label='Share conversation' title='Share conversation' className='rounded-lg p-2 hover:bg-ui-raised' onClick={() => open(active)}><Share2 className='size-4' /></button>}
        {active?.collaboration?.canInvite && <button disabled={busy} aria-label={toggleLabel} title={toggleLabel}
            className='flex min-w-0 items-center gap-1 rounded-lg p-2 hover:bg-ui-raised'
            onClick={() => active.isGroup ? save('', active, [], true) : current ? save('', active, [current.id]) : open(active)}>
            {active.isGroup ? <LockKeyhole className='size-4' /> : <><UsersRound className='size-4 shrink-0' /><span className='max-w-24 truncate text-xs'>{current?.name}</span></>}
        </button>}
        {error && !dialog.current?.open && <span role='alert'>{error}</span>}
        <dialog ref={dialog} aria-label='Group access' className='m-auto w-[min(25rem,92vw)] rounded-3xl border border-ui-border bg-ui-panel p-5 text-ui-text backdrop:bg-black/60'>
            <form className='grid gap-4' onSubmit={event => {
                event.preventDefault()
                void save(String(new FormData(event.currentTarget).get('title') || ''))
            }}>
                <div className='flex items-center justify-between gap-3'>
                    <strong className='truncate'>{target ? target.title : 'New group chat'}</strong>
                    <button type='button' aria-label='Close' onClick={() => dialog.current?.close()}><X className='size-4' /></button>
                </div>
                {!target && <input name='title' aria-label='Group name' placeholder='Group name' required maxLength={120} className='rounded-xl bg-ui-raised p-3' />}
                <div className='max-h-[40vh] overflow-y-auto'>
                    {choices.map(org => <label key={org.id} className='flex items-center gap-3 rounded-xl p-2 hover:bg-ui-raised'>
                        <input type='checkbox' checked={selected.includes(org.id)} onChange={event => setSelected(event.target.checked ? [...selected, org.id] : selected.filter(id => id !== org.id))} />
                        {org.name || org.id}
                    </label>)}
                    {!choices.length && <p>No eligible organizations</p>}
                    {selected.filter(id => !choices.some(org => org.id === id)).map(id => <button key={id} type='button' onClick={() => setSelected(selected.filter(value => value !== id))}>Remove access for {id}</button>)}
                </div>
                {error && <p role='alert'>{error}</p>}
                <button disabled={busy || (!target && !selected.length)} className='rounded-xl bg-ui-primary p-3 font-semibold text-ui-on-primary disabled:opacity-40'>{target ? 'Save access' : 'Create group'}</button>
            </form>
        </dialog>
    </div>
}
