'use client'

import { useEffect, useState } from 'react'

export default function useMusicPreferences() {
    const [bpm, setBpm] = useState(72)
    const [duration, setDuration] = useState(135)
    const [thinking, setThinking] = useState(false)
    const [loaded, setLoaded] = useState(false)

    useEffect(() => {
        let cancelled = false
        void fetch('/api/studio/music/preferences', { cache: 'no-store' }).then(async response => {
            if (!response.ok) return
            const payload = await response.json() as { preferences?: { bpm?: number, duration?: number, thinking?: boolean } }
            if (cancelled || !payload.preferences) return
            if (Number.isInteger(payload.preferences.bpm)) setBpm(Number(payload.preferences.bpm))
            if (Number.isInteger(payload.preferences.duration)) setDuration(Number(payload.preferences.duration))
            setThinking(payload.preferences.thinking === true)
        }).catch(() => undefined).finally(() => { if (!cancelled) setLoaded(true) })
        return () => { cancelled = true }
    }, [])

    useEffect(() => {
        if (!loaded) return
        const timeout = window.setTimeout(() => {
            void fetch('/api/studio/music/preferences', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bpm, duration, thinking }) })
        }, 450)
        return () => window.clearTimeout(timeout)
    }, [bpm, duration, thinking, loaded])

    return { bpm, setBpm, duration, setDuration, thinking, setThinking }
}
