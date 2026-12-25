'use client'

import { useEffect, useState } from 'react'
import { Sparkles } from 'lucide-react'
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
        {elapsedText(now - (Number.isFinite(start) ? start : mountedAt))}
    </span>
}

export function ThinkingIndicator({ label, createdAt, working }: {
    label?: string
    createdAt?: string
    working?: boolean
}) {
    const text = label?.trim().replace(/^✨\uFE0F?\s*/u, '') || (working ? 'Working' : 'Thinking')
    return <span className={styles.progress}>
        <span role='status' className={styles.label}>
            <Sparkles aria-hidden='true' size={12} strokeWidth={2.4} />
            <span>{text}</span>
        </span>
        <ElapsedTimer createdAt={createdAt} />
    </span>
}
