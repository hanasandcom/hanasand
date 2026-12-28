'use client'

import { Check, Copy } from 'lucide-react'
import { useState } from 'react'

export default function Command({ command, compact = false }: { command: string; compact?: boolean }) {
    const [status, setStatus] = useState('Copy')

    async function copy() {
        try {
            await navigator.clipboard.writeText(command)
            setStatus('Copied')
        } catch {
            setStatus('Select and copy manually')
        }
        window.setTimeout(() => setStatus('Copy'), 3000)
    }

    const Icon = status === 'Copied' ? Check : Copy
    if (compact) {
        return (
            <div className='mt-3 max-w-xl [container-type:inline-size]'>
                <div className='flex items-center gap-2 rounded-xl border border-ui-border bg-ui-panel py-1.5 pl-3 pr-1.5'>
                    <span aria-hidden className='hidden select-none font-mono text-ui-muted @[440px]:inline'>$</span>
                    <code className='min-w-0 flex-1 select-all font-mono text-[clamp(12px,2.85cqi,14px)] leading-5 [overflow-wrap:anywhere]'>{command}</code>
                    <button type='button' onClick={copy} aria-label={status} title={status}
                        className='grid size-10 shrink-0 place-items-center rounded-lg text-ui-muted transition hover:bg-ui-raised hover:text-ui-text'>
                        <Icon size={17} aria-hidden />
                    </button>
                </div>
                <span role='status' className={status === 'Select and copy manually' ? 'text-sm' : 'sr-only'}>{status === 'Copy' ? '' : status}</span>
            </div>
        )
    }
    return (
        <div className='mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-ui-border bg-ui-canvas p-3'>
            <code className='select-all text-sm [overflow-wrap:anywhere]'>{command}</code>
            <button type='button' onClick={copy} aria-live='polite'
                className='inline-flex items-center gap-2 rounded-md bg-ui-raised px-3 py-2 text-sm hover:text-ui-primary'>
                <Icon size={16} aria-hidden /> {status}
            </button>
        </div>
    )
}
