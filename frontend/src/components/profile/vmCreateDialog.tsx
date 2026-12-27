import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

export default function VmCreateDialog({ open, busy, close, children }: {
    open: boolean
    busy: boolean
    close: () => void
    children: ReactNode
}) {
    const ref = useRef<HTMLDialogElement>(null)
    useLayoutEffect(() => {
        const dialog = ref.current
        if (!dialog || !open) return
        const previous = document.body.style.overflow
        document.body.style.overflow = 'hidden'
        dialog.showModal()
        dialog.scrollTop = 0
        return () => {
            dialog.close()
            document.body.style.overflow = previous
        }
    }, [open])

    return <dialog ref={ref} aria-label='Create VM' onCancel={event => {
        event.preventDefault()
        if (!busy) close()
    }} onClick={event => {
        if (!busy && event.target === event.currentTarget) close()
    }} className={'m-auto max-h-[90dvh] w-[min(62rem,94vw)] max-w-none overflow-visible rounded-2xl ' +
        'border border-ui-border bg-ui-panel p-0 text-ui-text shadow-2xl backdrop:bg-black/55 backdrop:backdrop-blur-sm'}>
        <div className='max-h-[90dvh] overflow-y-auto overscroll-contain p-4 sm:p-6'>
            <header className='mb-4 flex items-center justify-between'>
                <h2 className='text-lg font-semibold'>Create VM</h2>
                <button type='button' disabled={busy} aria-label='Close VM creation controls' onClick={close}
                    className='grid size-9 place-items-center rounded-full text-ui-muted hover:bg-ui-raised hover:text-ui-text disabled:opacity-50'>
                    <X aria-hidden='true' className='size-4' />
                </button>
            </header>
            {children}
        </div>
    </dialog>
}
