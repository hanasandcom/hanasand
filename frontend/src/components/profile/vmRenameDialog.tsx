import { useEffect, useRef, useState } from 'react'
import fetchWithRetry from '@/utils/fetchWithRetry'
import { vmActionStyle } from '../vms/actionStyle'

export default function VmRenameDialog({ vm, close, saved }: {
    vm: VM
    close: () => void
    saved: (displayName: string) => void
}) {
    const dialog = useRef<HTMLDialogElement>(null)
    const current = vm.display_name || vm.name
    const [draft, setDraft] = useState(current)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    useEffect(() => {
        const element = dialog.current
        element?.showModal()
        element?.querySelector('input')?.select()
        return () => element?.close()
    }, [])

    async function save() {
        const displayName = draft.trim()
        if (busy || !displayName || displayName === current) return
        setBusy(true)
        setError('')
        try {
            const response = await fetchWithRetry(`/api/backend/vm/${encodeURIComponent(vm.name)}/display-name`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ displayName }),
                retries: 0,
                timeoutMs: 15000,
            })
            if (response.status !== 200) {
                const result = await response.json().catch(() => null)
                setError(result?.error || 'Could not rename this VM.')
                return
            }
            saved(displayName)
            close()
        } catch {
            setError('Connection interrupted. Check the current name before trying again.')
        } finally { setBusy(false) }
    }

    return <dialog ref={dialog} aria-label='Rename VM' onCancel={event => { event.preventDefault(); if (!busy) close() }}
        className='m-auto w-11/12 max-w-md rounded-2xl border border-ui-border bg-ui-panel p-5 text-ui-text backdrop:bg-ui-backdrop'>
        <form className='grid gap-4' onSubmit={event => { event.preventDefault(); void save() }}>
            <h2 className='text-lg font-semibold'>Rename VM</h2>
            <label className='grid gap-2 text-sm'>Display name
                <input required pattern='[A-Za-z0-9][A-Za-z0-9._\-]{0,62}'
                    title='Start with a letter or digit. Use letters, digits, dots, underscores or hyphens.'
                    maxLength={63} autoComplete='off' spellCheck={false} value={draft} disabled={busy}
                    onChange={event => setDraft(event.target.value)}
                    className='min-w-0 rounded-lg border border-ui-border bg-ui-canvas px-3 py-2' />
            </label>
            <p className='wrap-anywhere text-sm text-ui-muted'>The instance ID and SSH username stay {vm.name}.</p>
            {error && <p role='alert' className='text-sm text-ui-danger'>{error}</p>}
            <div className='flex justify-end gap-2'>
                <button type='button' className={`${vmActionStyle} px-3`} disabled={busy} onClick={close}>Cancel</button>
                <button type='submit' className={`${vmActionStyle} bg-ui-raised px-4`}
                    disabled={busy || !draft.trim() || draft.trim() === current}>{busy ? 'Saving…' : 'Save'}</button>
            </div>
        </form>
    </dialog>
}
