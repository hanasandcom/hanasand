'use client'

import { useEffect, useState } from 'react'
import { Sparkles } from 'lucide-react'
import styles from './ThinkingIndicator.module.css'

export function ThinkingIndicator({ label = 'Thinking' }: { label?: string }) {
    const [dots, setDots] = useState(1)
    useEffect(() => {
        const timer = window.setInterval(() => setDots(value => value % 3 + 1), 500)
        return () => window.clearInterval(timer)
    }, [])
    return <span role='status' aria-label='Thinking' className='inline-flex items-center gap-1.5 font-medium'>
        <Sparkles aria-hidden='true' className={`h-3.5 w-3.5 text-ui-primary ${styles.sparkle}`} />
        <span className={styles.gradient}>{label}<span aria-hidden='true'>{'.'.repeat(dots)}</span></span>
    </span>
}
