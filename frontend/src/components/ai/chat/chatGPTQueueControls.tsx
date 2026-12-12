'use client'

import { ArrowDown, RefreshCw } from 'lucide-react'

export function ChatGPTQueueControls({ priority, onPriorityChange, onRefresh }: {
    priority: 'now' | 'next'
    onPriorityChange: (value: 'now' | 'next') => void
    onRefresh: () => void
}) {
    return <>
        <button type='button' aria-pressed={priority === 'next'} onClick={() => onPriorityChange('next')} className={priority === 'next' ? selectedButton : plainButton}>Queue</button>
        <button type='button' aria-pressed={priority === 'now'} onClick={() => onPriorityChange('now')} className={priority === 'now' ? selectedButton : plainButton}>
            <ArrowDown className='h-3.5 w-3.5' />
            Now
        </button>
        <button type='button' aria-label='Refresh ChatGPT activity' title='Refresh activity' onClick={onRefresh} className={roundButton}>
            <RefreshCw className='h-4 w-4' />
        </button>
    </>
}

const roundButton = 'grid h-9 w-9 place-items-center rounded-full text-ui-muted transition hover:bg-ui-raised hover:text-ui-text'
const plainButton = 'inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-ui-muted transition hover:bg-ui-raised hover:text-ui-text'
const selectedButton = 'inline-flex h-8 items-center gap-1.5 rounded-full bg-ui-raised px-3 text-xs font-semibold text-ui-text'
