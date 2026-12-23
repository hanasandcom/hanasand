'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { ManagedUserRoles, saveMemberRole, roleChoices } from './managedUserRoles'
import config from '@/config'
import { getCookie } from '@/utils/cookies/cookies'

export default function EditUserDialog({ user, close }: { user: User, close: () => void }) {
    const dialog = useRef<HTMLDialogElement>(null)
    const [pending, setPending] = useState(false)
    const [error, setError] = useState('')
    const [saved, setSaved] = useState(user)
    const router = useRouter()
    useEffect(() => { dialog.current?.showModal() }, [])

    async function save(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (pending) return
        const form = new FormData(event.currentTarget)
        const email = String(form.get('email')).trim()
        const name = String(form.get('name')).trim()
        const completed: string[] = []
        setPending(true)
        setError('')
        try {
            const id = getCookie('id')
            const token = getCookie('access_token')
            if (!id || !token) throw new Error('Sign in again to save changes.')
            const headers = { id, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
            if (name !== saved.name || email !== (saved.email || '')) {
                const response = await fetch(`${config.url.api}/user/${encodeURIComponent(user.id)}/details`, {
                    method: 'PUT',
                    headers,
                    body: JSON.stringify({ name, email: email === (saved.email || '') ? undefined : email }),
                })
                if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || 'Unable to update user.')
                setSaved(previous => ({ ...previous, name, email }))
                completed.push('account details')
            }
            for (const org of saved.organization_memberships || []) {
                const role = form.get(`role-${org.id}`)
                if (typeof role !== 'string' || role === org.role || !roleChoices(org).some(choice => choice === role)) continue
                await saveMemberRole(user.id, org, role, headers)
                setSaved(previous => ({
                    ...previous,
                    organization_memberships: previous.organization_memberships?.map(item => item.id === org.id ? { ...item, role } : item),
                }))
                completed.push(org.name)
            }
            router.refresh()
            dialog.current?.close()
        } catch (reason) {
            const message = reason instanceof Error ? reason.message : 'Unable to update user.'
            if (completed.length) router.refresh()
            setError(completed.length ? `Saved ${completed.join(', ')}. ${message}` : message)
        } finally {
            setPending(false)
        }
    }

    return <dialog ref={dialog} onClose={close} onCancel={event => { if (pending) event.preventDefault() }}
        aria-label='Edit user'
        className='m-auto max-h-[90dvh] w-[min(28rem,92vw)] overflow-y-auto
             rounded-xl border border-ui-border bg-ui-panel p-5 text-ui-text backdrop:bg-black/60'>
        <form onSubmit={save} className='grid gap-4 text-sm'>
            <div><h2 className='text-lg font-semibold'>Edit user</h2><p className='text-ui-muted'>@{user.username || user.id}</p></div>
            <label className='grid gap-1'>Name
                <input name='name' required maxLength={100} defaultValue={user.name} disabled={pending}
                    className='rounded-lg border border-ui-border bg-ui-raised px-3 py-2' />
            </label>
            <label className='grid gap-1'>Email
                <input name='email' type='email' required={Boolean(user.email)}
                    maxLength={254} defaultValue={user.email || ''} disabled={pending}
                    className='rounded-lg border border-ui-border bg-ui-raised px-3 py-2' />
                <span className='text-xs text-ui-muted'>Changing this address also changes where password reset codes are sent.</span>
            </label>
            <ManagedUserRoles user={saved} pending={pending} />
            {error && <p role='alert'>{error}</p>}
            <div className='flex justify-end gap-2'>
                <button type='button' disabled={pending} onClick={() => dialog.current?.close()}
                    className='rounded-lg px-3 py-2 hover:bg-ui-raised'>Cancel</button>
                <button disabled={pending} className='rounded-lg bg-ui-text px-3 py-2 font-semibold text-ui-panel'>
                    {pending ? 'Saving…' : 'Save changes'}
                </button>
            </div>
        </form>
    </dialog>
}
