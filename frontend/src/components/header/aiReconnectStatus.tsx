'use client'

import { useEffect, useState } from 'react'

export function AIReconnectStatus({ active }: { active: boolean }) {
    const [phase, setPhase] = useState(0)

    useEffect(() => {
        if (!active) return
        const timer = window.setInterval(() => setPhase((value) => (value + 1) % 4), 600)
        return () => window.clearInterval(timer)
    }, [active])

    if (!active) return null
    const visibleBars = phase === 3 ? 0 : phase + 1

    return <span
        role='status'
        aria-label='Reconnecting to Hanasand GPT'
        className='flex items-center gap-1.5 text-xs text-ui-muted'
    >
        <svg viewBox='0 0 24 24' aria-hidden='true' className='-translate-y-0.5 h-5 w-5 text-[#e02020]'>
            <path
                d='M9 16a4 4 0 0 1 6 0'
                className={visibleBars >= 1 ? 'fill-none stroke-current' : 'fill-none stroke-ui-border'}
                strokeWidth='2'
                strokeLinecap='round'
            />
            <path
                d='M6.5 13a8 8 0 0 1 11 0'
                className={visibleBars >= 2 ? 'fill-none stroke-current' : 'fill-none stroke-ui-border'}
                strokeWidth='2'
                strokeLinecap='round'
            />
            <path
                d='M4 10a11 11 0 0 1 16 0'
                className={visibleBars >= 3 ? 'fill-none stroke-current' : 'fill-none stroke-ui-border'}
                strokeWidth='2'
                strokeLinecap='round'
            />
            <circle cx='12' cy='19' r='1.5' className='fill-current' />
        </svg>
        <span>Reconnecting…</span>
    </span>
}
