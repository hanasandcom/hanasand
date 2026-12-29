'use client'

import { useEffect, useState } from 'react'
import type { streamingTool } from './streamingTool'
import { Clock3, FolderPlus, Wrench, Sparkles } from 'lucide-react'
import styles from './ThinkingIndicator.module.css'

export function elapsedText(milliseconds: number) {
    const seconds = Math.max(1, Math.round(milliseconds / 1000))
    if (seconds < 60) return `${seconds}s`
    const minutes = Math.floor(seconds / 60)
    const rest = `${minutes % 60}m ${seconds % 60}s`
    return minutes < 60 ? rest : `${Math.floor(minutes / 60)}h ${rest}`
}

function ElapsedTimer({ createdAt }: { createdAt?: string }) {
    const [mountedAt] = useState(() => Date.now())
    const [now, setNow] = useState(mountedAt)
    const start = Date.parse(createdAt ?? '')
    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 1000)
        return () => window.clearInterval(timer)
    }, [])
    return <span role='timer' className={styles.timer} suppressHydrationWarning>
        <Clock3 size={13} aria-hidden />{elapsedText(now - (Number.isFinite(start) ? start : mountedAt))}
    </span>
}

export function ThinkingIndicator({ label, createdAt, working, activity }: {
    activity?: ReturnType<typeof streamingTool>['activity']
    label?: string
    createdAt?: string
    working?: boolean
}) {
    if (activity) {
        const Icon = activity.project ? FolderPlus : Wrench
        return <span className={styles.progress}>
            <span role='status' className='flex min-w-0 items-center gap-2 text-ui-muted'>
                <Icon size={15} aria-hidden className='shrink-0 motion-safe:animate-pulse' />
                <span className='truncate'>{activity.label}</span>
                {activity.name && <span className='max-w-[40%] truncate text-ui-text'>{activity.name}</span>}
                {activity.files && <span className='shrink-0 rounded-full bg-ui-raised px-2 py-0.5 text-xs'>
                    {activity.files} {activity.files === 1 ? 'file' : 'files'}
                </span>}
            </span>
            <ElapsedTimer createdAt={createdAt} />
        </span>
    }
    const text = label?.trim().replace(/^✨\uFE0F?\s*/u, '') || (working ? 'Working' : 'Thinking')
    return <span className={styles.progress}>
        <span role='status' className={styles.label}>
            <Sparkles aria-hidden='true' size={12} strokeWidth={2.4} />
            <span>{text}</span>
        </span>
        <ElapsedTimer createdAt={createdAt} />
    </span>
}
