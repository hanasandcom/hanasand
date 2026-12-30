'use client'

import { useEffect, useState } from 'react'
import { ArrowUp, Sparkles } from 'lucide-react'

const examples = [
    'Next.js frontend for a bakery…',
    'Gaming website…',
    'Nginx landing page…',
    'Bakery website…',
    'Minecraft server…',
    'Portfolio website…',
]

export default function VmSetupPrompt({ visible, value, creating, generate, onChange }: {
    visible: boolean
    value: string
    creating: boolean
    generate: () => Promise<void>
    onChange: (value: string) => void
}) {
    const [example, setExample] = useState(0)
    const [focused, setFocused] = useState(false)
    useEffect(() => {
        if (!visible || focused || value || creating || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
        const timer = window.setInterval(() => setExample(index => (index + 1) % examples.length), 4000)
        return () => window.clearInterval(timer)
    }, [visible, focused, value, creating])

    const disabled = creating || value.trim().length < 3
    return <div className={'flex min-w-0 items-center gap-2 rounded-xl border border-ui-border bg-ui-panel py-1 pl-3 pr-1 '
        + 'focus-within:ring-2 focus-within:ring-ui-primary/40'}>
        <Sparkles className='size-4 shrink-0 text-ui-muted' aria-hidden/>
        <input value={value} onChange={event => onChange(event.target.value)}
            aria-label='Describe what you want to build'
            placeholder={examples[example]} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
            maxLength={1200} disabled={creating}
            onKeyDown={event => {
                if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
                event.preventDefault()
                if (!disabled && !event.repeat) void generate()
            }}
            className='h-10 min-w-0 flex-1 bg-transparent text-sm text-ui-text outline-none placeholder:text-ui-muted' />
        <button type='button' aria-label='Create VM from description' title='Create VM from description (Enter)'
            onClick={generate} disabled={disabled}
            className='grid size-9 shrink-0 place-items-center rounded-full bg-ui-text text-ui-canvas
                disabled:bg-ui-raised disabled:text-ui-muted'>
            <ArrowUp className='size-4' />
        </button>
    </div>
}
