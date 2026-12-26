import { CheckCircle2, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { useVmConsoleBootLog } from './useVmConsoleBootLog'

export function RestartOverlay({ boot }: { boot: ReturnType<typeof useVmConsoleBootLog> }) {
    const ref = useRef<HTMLDialogElement>(null)
    useLayoutEffect(() => {
        const dialog = ref.current
        dialog?.showModal()
        return () => dialog?.close()
    }, [])
    return <dialog ref={ref} aria-label='Restart log' onCancel={() => boot.setExpanded(false)}
        className={'m-auto h-[94dvh] max-h-none w-[96vw] max-w-none rounded-xl border border-ui-border '
            + 'bg-ui-canvas text-ui-text backdrop:bg-black/60 open:flex open:flex-col'}>
        <header className='flex shrink-0 items-center justify-between border-b border-ui-border bg-ui-panel px-4 py-2'>
            <h2 className='font-semibold'>Restart log</h2>
            <button type='button' aria-label='Close restart log' onClick={() => boot.setExpanded(false)}
                className='grid size-9 place-items-center rounded-lg text-ui-muted hover:bg-ui-raised hover:text-ui-text'>
                <X className='size-4' />
            </button>
        </header>
        {boot.error && <p role='alert' className='p-3 text-sm text-ui-muted'>{boot.error}</p>}
        <pre aria-label='VM restart log' ref={boot.panel}
            className='min-h-0 flex-1 overflow-auto whitespace-pre-wrap wrap-anywhere p-4 font-mono text-xs leading-5'>
            {boot.output || 'Waiting for boot output…'}
        </pre>
    </dialog>
}

export function VmReadyToast({ message }: { message: string }) {
    const [seconds, setSeconds] = useState(5)
    useEffect(() => {
        if (!seconds) return
        const timer = window.setInterval(() => {
            if (document.hidden || document.querySelector('dialog[open]')) return
            setSeconds(value => value - 1)
        }, 1000)
        return () => window.clearInterval(timer)
    }, [seconds])
    if (seconds <= 0) return null
    return <div role='status'
        className={'fixed right-4 top-4 z-[1100] flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-xl border '
            + 'border-ui-success bg-green-950 px-4 py-3 text-sm text-green-100 shadow-xl'}>
        <CheckCircle2 className='size-5 shrink-0 text-green-300' />
        {message}
        <span className='relative grid size-7 shrink-0 place-items-center text-xs tabular-nums' aria-hidden>
            <svg viewBox='0 0 28 28' className='absolute size-7 -rotate-90 text-green-300'>
                <circle cx='14' cy='14' r='12' fill='none' stroke='currentColor' strokeWidth='2'
                    pathLength='5' strokeDasharray='5' strokeDashoffset={5 - seconds} />
            </svg>
            {seconds}
        </span>
        <button type='button' aria-label='Dismiss notification' onClick={() => setSeconds(0)}><X className='size-4' /></button>
    </div>
}
