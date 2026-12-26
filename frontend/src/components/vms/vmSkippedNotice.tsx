import { useEffect, useRef } from 'react'

export default function VmSkippedNotice() {
    const dialog = useRef<HTMLDialogElement>(null)
    useEffect(() => {
        const url = new URL(window.location.href)
        if (url.searchParams.get('skipped') !== 'hanasand-desktop') return
        dialog.current?.showModal()
        url.searchParams.delete('skipped')
        window.history.replaceState(window.history.state, '', url)
    }, [])
    return <dialog ref={dialog} aria-label='Installation notice'
        className='m-auto w-11/12 max-w-md rounded-2xl border border-ui-border bg-ui-panel p-5 text-ui-text backdrop:bg-ui-backdrop'>
        <h2 className='font-semibold'>Hanasand Desktop wasn’t installed</h2>
        <p className='my-3 text-sm text-ui-muted'>The Linux release isn’t ready yet.</p>
        <form method='dialog' className='text-right'>
            <button className='rounded-lg bg-ui-primary px-4 py-2 text-sm text-ui-on-primary'>OK</button>
        </form>
    </dialog>
}
