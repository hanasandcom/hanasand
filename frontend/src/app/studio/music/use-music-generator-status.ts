'use client'

import { useEffect, useState } from 'react'

export default function useMusicGeneratorStatus(onAuthRequired: (required: boolean) => void) {
    const [ready, setReady] = useState<boolean | null>(null)
    const [message, setMessage] = useState('')

    useEffect(() => {
        let cancelled = false
        const timeout = window.setTimeout(() => {
            if (!cancelled) {
                setReady(false)
                setMessage('Generator status timed out')
            }
        }, 5000)
        void fetch('/api/studio/music/status', {
            cache: 'no-store',
            signal: AbortSignal.timeout(4000),
        })
            .then(async response => {
                const data = await response.json()
                if (cancelled) return
                if (response.status === 401) {
                    setReady(false)
                    onAuthRequired(true)
                    setMessage('Login required.')
                    return
                }
                setReady(response.ok && data.ready === true)
                setMessage(response.ok && data.ready === true ? '' : 'Local generator offline')
            })
            .catch(() => {
                if (!cancelled) {
                    setReady(false)
                    setMessage('Local generator offline')
                }
            })
            .finally(() => window.clearTimeout(timeout))
        return () => {
            cancelled = true
            window.clearTimeout(timeout)
        }
    }, [onAuthRequired])


    return { ready, message }
}
