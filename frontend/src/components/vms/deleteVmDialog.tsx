'use client'

import { useEffect, useId, useRef, useState } from 'react'

export default function DeleteVmDialog({ name, busy, onCancel, onConfirm }: {
    name: string; busy: boolean; onCancel: () => void; onConfirm: (confirmation: string) => void
}) {
    const dialog = useRef<HTMLDialogElement>(null)
    const titleId = useId()
    const descriptionId = useId()
    const [confirmation, setConfirmation] = useState('')
    useEffect(() => {
        const element = dialog.current
        element?.showModal()
        element?.focus({ preventScroll: true })
        return () => element?.close()
    }, [])
    return <dialog ref={dialog} tabIndex={-1} aria-labelledby={titleId} aria-describedby={descriptionId} onCancel={event => { event.preventDefault(); if (!busy) onCancel() }} className='m-auto w-[calc(100%_-_2rem)] max-w-md rounded-xl border border-ui-border bg-ui-panel p-5 text-ui-text shadow-xl outline-none backdrop:bg-ui-backdrop'>
        <form onSubmit={event => { event.preventDefault(); if (!busy && confirmation === name) onConfirm(confirmation) }}>
            <h2 id={titleId} className='text-lg font-semibold'>Delete {name}?</h2>
            <p id={descriptionId} className='mt-2 text-sm text-ui-muted'>
                The VM will stop. You can restore it for 14 days before its disk is permanently deleted.
                If the instance is already missing, its record is deleted immediately.
            </p>
            <label className='mt-4 grid gap-2 text-sm'><span>Type <strong>{name}</strong> to confirm</span>
                <input autoComplete='off' spellCheck={false} value={confirmation} disabled={busy} onChange={event => setConfirmation(event.target.value)} className='rounded-lg border border-ui-border bg-ui-canvas px-3 py-2 text-ui-text focus:outline-1 focus:outline-ui-border' />
            </label>
            <div className='mt-5 flex justify-end gap-2'>
                <button type='button' disabled={busy} onClick={onCancel} className='rounded-lg border border-ui-border px-3 py-2 disabled:opacity-50'>Cancel</button>
                <button type='submit' disabled={busy || confirmation !== name} className='min-w-32 rounded-lg border border-ui-danger/35 bg-ui-danger/10 px-3 py-2 text-center font-semibold text-ui-danger disabled:cursor-not-allowed disabled:opacity-50'>{busy ? 'Deleting VM…' : 'Delete VM'}</button>
            </div>
        </form>
    </dialog>
}
