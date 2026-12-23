'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import config from '@/config'
import { getCookie } from '@/utils/cookies/cookies'

export default function EditUserDialog({ user, close }: { user: User, close: () => void }) {
    const dialog = useRef<HTMLDialogElement>(null)
    const [pending, setPending] = useState(false)
    const [error, setError] = useState('')
    const router = useRouter()
    useEffect(() => { dialog.current?.showModal() }, [])

    async function save(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (pending) return
        const form = new FormData(event.currentTarget)
        const email = String(form.get('email')).trim()
        setPending(true)
        setError('')
        try {
            const id = getCookie('id')
            const token = getCookie('access_token')
            if (!id || !token) throw new Error('Sign in again to save changes.')
            const response = await fetch(`${config.url.api}/user/${encodeURIComponent(user.id)}/details`, {
                method: 'PUT',
                headers: { id, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: form.get('name'), email: email === (user.email || '') ? undefined : email }),
            })
            if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || 'Unable to update user.')
            router.refresh()
            dialog.current?.close()
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : 'Unable to update user.')
        } finally {
            setPending(false)
        }
    }

    return <dialog ref={dialog} onClose={close} onCancel={event => { if (pending) event.preventDefault() }}
        aria-label='Edit user'
        className='m-auto w-[min(26rem,92vw)] rounded-xl border border-ui-border bg-ui-panel p-5 text-ui-text backdrop:bg-black/60'>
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
