import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Copy, KeyRound, X } from 'lucide-react'

export default function ResetPassword({ id, closeMenu }: { id: string, closeMenu: () => void }) {
    const dialog = useRef<HTMLDialogElement>(null)
    const [link, setLink] = useState('')
    const [error, setError] = useState('')
    const [busy, setBusy] = useState(false)
    const [copied, setCopied] = useState(false)
    useEffect(() => {
        if (link || error) dialog.current?.showModal()
        if (!link) return
        const timer = setTimeout(() => dialog.current?.close(), 15 * 60_000)
        return () => clearTimeout(timer)
    }, [link, error])

    async function generate() {
        closeMenu()
        setBusy(true)
        try {
            const response = await fetch('/api/admin/reset-link', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ targetId: id }), cache: 'no-store',
            })
            const body = await response.json()
            if (response.ok && body.link) setLink(body.link)
            else setError(body.error || 'Could not create the link.')
        } catch {
            setError('Could not reach Identity.')
        } finally {
            setBusy(false)
        }
    }

    return <>
        <button type='button' disabled={busy} onClick={generate}
            className='flex w-full items-center gap-2 rounded-md px-3 py-2 text-left hover:bg-ui-raised'>
            <KeyRound size={16} />{busy ? 'Creating link…' : 'Reset Password'}
        </button>
        {(link || error) && createPortal(<dialog ref={dialog} aria-label='Reset Password' onClose={() => { setLink(''); setError(''); setCopied(false) }}
            className='m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-ui-border bg-ui-panel p-6 text-ui-text shadow-xl backdrop:bg-black/60'>
            <div className='flex items-center justify-between gap-3'>
                <h2 className='text-lg font-semibold'>Reset Password</h2>
                <button type='button' aria-label='Close' onClick={() => dialog.current?.close()}><X size={18} /></button>
            </div>
            <p className='mt-3 wrap-anywhere text-sm'>{id}</p>
            {link && <>
                <p className='my-3 text-sm text-ui-muted'>Share privately with this user. The link works once and expires in 15 minutes.</p>
                <input readOnly value={link} aria-label='Password reset link' onFocus={event => event.target.select()}
                    className='w-full rounded-lg border border-ui-border bg-ui-raised p-3 text-sm' />
                <button type='button' className='mt-4 flex items-center gap-2 rounded-full bg-ui-text px-4 py-2 text-ui-panel'
                    onClick={async () => {
                        try { await navigator.clipboard.writeText(link); setCopied(true); setError('') }
                        catch { setError('Select the link and copy it manually.') }
                    }}><Copy size={16} />{copied ? 'Copied' : 'Copy link'}</button>
            </>}
            {error && <p role='alert' className='mt-3 text-ui-danger'>{error}</p>}
        </dialog>, document.body)}
    </>
}
