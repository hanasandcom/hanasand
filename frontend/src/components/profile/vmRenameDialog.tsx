import { useEffect, useRef, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { copyTextToClipboard } from '@/utils/copyTextToClipboard'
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
    const [copyStatus, setCopyStatus] = useState('')
    useEffect(() => {
        if (!copyStatus) return
        const timer = setTimeout(() => setCopyStatus(''), 2000)
        return () => clearTimeout(timer)
    }, [copyStatus])

    async function copyId() {
        setCopyStatus(await copyTextToClipboard(vm.name) ? 'Copied' : 'Copy failed')
    }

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
            <div className='flex min-w-0 flex-wrap items-center justify-between gap-2'>
                <h2 className='text-lg font-semibold'>Rename VM</h2>
                <div className='ml-auto flex min-w-0 items-center gap-1 text-sm text-ui-muted'>
                    <code className='select-all wrap-anywhere'>{vm.name}</code>
                    <button type='button' aria-label='Copy instance ID' title={copyStatus || 'Copy instance ID'} onClick={copyId}
                        className='grid size-8 shrink-0 place-items-center rounded-md hover:bg-ui-raised hover:text-ui-text'>
                        {copyStatus === 'Copied' ? <Check className='size-4 text-ui-success' /> : <Copy className='size-4' />}
                    </button>
                    <span role='status' className={copyStatus === 'Copy failed' ? 'text-xs text-ui-danger' : 'sr-only'}>{copyStatus}</span>
                </div>
            </div>
            <label className='grid gap-2 text-sm'>Display name
                <input required pattern='[A-Za-z0-9][A-Za-z0-9._\-]{0,62}'
                    title='Start with a letter or digit. Use letters, digits, dots, underscores or hyphens.'
                    maxLength={63} autoComplete='off' spellCheck={false} value={draft} disabled={busy}
                    onChange={event => setDraft(event.target.value)}
                    className='min-w-0 rounded-lg border border-ui-border bg-ui-canvas px-3 py-2' />
            </label>
            {error && <p role='alert' className='text-sm text-ui-danger'>{error}</p>}
            <div className='flex justify-end gap-2'>
                <button type='button' className={`${vmActionStyle} px-3`} disabled={busy} onClick={close}>Cancel</button>
                <button type='submit' className={`${vmActionStyle} bg-ui-raised px-4`}
                    disabled={busy || !draft.trim() || draft.trim() === current}>{busy ? 'Saving…' : 'Save'}</button>
            </div>
        </form>
    </dialog>
}
