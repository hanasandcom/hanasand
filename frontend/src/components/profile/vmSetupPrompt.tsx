'use client'

import { useEffect, useState } from 'react'
import { Loader2, Sparkles } from 'lucide-react'

const examples = [
    'Next.js frontend for a bakery…',
    'Gaming website…',
    'Nginx landing page…',
    'Bakery website…',
    'Minecraft server…',
    'Portfolio website…',
]

export default function VmSetupPrompt({ visible, value, creating, busy, generate, onChange }: {
    visible: boolean
    value: string
    creating: boolean
    busy: boolean
    generate: () => Promise<void>
    onChange: (value: string) => void
}) {
    const [example, setExample] = useState(0)
    const [focused, setFocused] = useState(false)
    useEffect(() => {
        if (!visible || focused || value || creating || busy || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
        const timer = window.setInterval(() => setExample(index => (index + 1) % examples.length), 4000)
        return () => window.clearInterval(timer)
    }, [visible, focused, value, creating, busy])

    const disabled = creating || busy || value.trim().length < 3
    return <div className={'flex min-w-0 items-center rounded-lg border border-ui-border bg-ui-raised '
        + 'focus-within:ring-2 focus-within:ring-ui-primary/40'}>
        <button type='button' aria-label='Generate setup' title='Generate setup (Enter)' onClick={generate} disabled={disabled}
            className='grid size-10 shrink-0 place-items-center rounded-lg text-ui-primary hover:bg-ui-panel disabled:text-ui-muted'>
            {busy ? <Loader2 className='size-4 animate-spin' /> : <Sparkles className='size-4' />}
        </button>
        <input value={value} onChange={event => onChange(event.target.value)}
            aria-label='Describe what you want to build'
            placeholder={examples[example]} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
            maxLength={1200} disabled={creating || busy}
            onKeyDown={event => {
                if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
                event.preventDefault()
                if (!disabled && !event.repeat) void generate()
            }}
            className='h-10 min-w-0 flex-1 bg-transparent pr-3 text-sm text-ui-text outline-none placeholder:text-ui-muted' />
    </div>
}
