'use client'

import { useEffect, useRef, useState } from 'react'
import { Check, X } from 'lucide-react'

export function ChatConversationInlineRename({ initialValue, onSave, onCancel }: {
    initialValue: string
    onSave: (value: string) => void
    onCancel: () => void
}) {
    const [value, setValue] = useState(initialValue)
    const inputRef = useRef<HTMLInputElement>(null)

    useEffect(() => {
        inputRef.current?.focus()
        inputRef.current?.select()
    }, [])

    function submit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault()
        const title = value.trim()
        if (title) onSave(title)
    }

    return <form className='flex min-w-0 flex-1 items-center gap-1' aria-label={`Rename ${initialValue}`} onSubmit={submit}>
        <input
            ref={inputRef}
            aria-label='Chat name'
            value={value}
            onChange={(event) => setValue(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); onCancel() } }}
            className='min-w-0 flex-1 rounded-md border border-ui-border bg-ui-raised px-2 py-1 text-sm text-ui-text outline-none focus:border-ui-border focus:ring-1 focus:ring-ui-border/40'
        />
        <button type='submit' aria-label='Save chat name' className='grid h-7 w-7 place-items-center rounded-md text-ui-muted transition-colors hover:bg-ui-panel hover:text-ui-text focus-visible:bg-ui-panel focus-visible:text-ui-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ui-primary'><Check aria-hidden='true' className='h-3.5 w-3.5' /></button>
        <ChatConversationMiniButton label='Cancel rename' icon={<X />} onClick={onCancel} />
    </form>
}

export function ChatConversationMiniButton({ label, icon, onClick }: { label: string, icon: React.ReactNode, onClick: () => void }) {
    return <button
        type='button'
        aria-label={label}
        title={label}
        onClick={(event) => { event.stopPropagation(); onClick() }}
        className='grid h-7 w-7 place-items-center rounded-md text-ui-muted transition-colors hover:bg-ui-panel hover:text-ui-text focus-visible:bg-ui-panel focus-visible:text-ui-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ui-primary'
    >
        <span className='[&>svg]:h-3.5 [&>svg]:w-3.5'>{icon}</span>
    </button>
}

