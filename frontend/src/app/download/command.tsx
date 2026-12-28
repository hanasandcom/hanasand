'use client'

import { Check, Copy } from 'lucide-react'
import { useState } from 'react'

export default function Command({ command }: { command: string }) {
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
