'use client'

import { useRef, useState } from 'react'
import { useMailUiApi, type MailUiApi } from '../api.js'
import { toolbarButton } from './utils.js'

export function MailReminders({ user, open }: { user: string, open: (id: string) => void }) {
    const api = useMailUiApi()
    const modal = useRef<HTMLDialogElement>(null)
    const [rows, setRows] = useState<Awaited<ReturnType<MailUiApi['reminders']>>['reminders']>()
    const [error, setError] = useState('')
    async function refresh() {
        setRows(undefined)
        setError('')
        try { setRows((await api.reminders(user)).reminders) }
        catch { setError('Could not load reminders.') }
    }
    return <>
        <button className={toolbarButton + ' self-start'} onClick={() => { modal.current?.showModal(); void refresh() }}>
            Mail reminders
        </button>
        <dialog ref={modal} aria-label='Mail reminders'
            className='m-auto w-full max-w-lg rounded-xl border border-ui-border bg-ui-panel p-5 text-ui-text backdrop:bg-black/60'>
            <div className='flex items-center justify-between'>
                <h2 className='font-semibold'>Mail reminders</h2>
                <button className={toolbarButton} onClick={() => modal.current?.close()}>Close</button>
            </div>
            {error && <p role='alert'>{error}</p>}
            {!error && !rows && <p role='status'>Loading…</p>}
            {rows?.length === 0 && <p>No reminders.</p>}
            {rows?.map(row => <div key={row.id} className='flex items-center gap-3 border-b border-ui-border py-3'>
                <button className='min-w-0 flex-1 text-left' onClick={() => { modal.current?.close(); open(row.messageId) }}>
                    <strong>{row.subject || 'No subject'}</strong>
                    <span className='block text-xs text-ui-muted'>{row.sender} · {new Date(row.createdAt).toLocaleString()}</span>
                </button>
                <button className={toolbarButton} onClick={() => void api.complete(row.id)
                    .then(refresh).catch(() => setError('Could not complete reminder.'))}>Done</button>
            </div>)}
        </dialog>
    </>
}
