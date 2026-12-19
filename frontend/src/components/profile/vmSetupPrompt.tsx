'use client'

import { Loader2, Sparkles } from 'lucide-react'

export default function VmSetupPrompt({ value, creating, busy, generate, onChange }: {
    value: string
    creating: boolean
    busy: boolean
    generate: () => Promise<void>
    onChange: (value: string) => void
}) {
    const disabled = creating || busy || value.trim().length < 3
    return <div className={'flex min-w-0 items-center rounded-lg border border-ui-border bg-ui-raised '
        + 'focus-within:ring-2 focus-within:ring-ui-primary/40'}>
        <button type='button' aria-label='Generate setup' title='Generate setup (Enter)' onClick={generate} disabled={disabled}
            className='grid size-10 shrink-0 place-items-center rounded-lg text-ui-primary hover:bg-ui-panel disabled:text-ui-muted'>
            {busy ? <Loader2 className='size-4 animate-spin' /> : <Sparkles className='size-4' />}
        </button>
        <input value={value} onChange={event => onChange(event.target.value)}
            aria-label='Describe what you want to build'
            placeholder='Describe what you want to build, like a custom app or an Nginx site'
            maxLength={1200} disabled={creating || busy}
            onKeyDown={event => {
                if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
                event.preventDefault()
                if (!disabled && !event.repeat) void generate()
            }}
            className='h-10 min-w-0 flex-1 bg-transparent pr-3 text-sm text-ui-text outline-none placeholder:text-ui-muted' />
    </div>
}
