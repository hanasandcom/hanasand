'use client'

import { useEffect, useState } from 'react'

export type PreviewProgress = {
    phase: 'catalog' | 'model' | 'geometry' | 'texture'
    loaded: number
    total: number
    startedAt: number
}

export default function PreviewLoading({ progress, studio = false }: { progress: PreviewProgress, studio?: boolean }) {
    const [now, setNow] = useState(Date.now())
    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 1000)
        return () => window.clearInterval(timer)
    }, [])
    const elapsed = Math.max(0, (now - progress.startedAt) / 1000)
    const remaining = progress.loaded > 0 && progress.loaded < progress.total && elapsed >= 0.5
        ? Math.max(1, Math.ceil(elapsed * (progress.total - progress.loaded) / progress.loaded))
        : null
    const detail = progress.phase === 'catalog' ? 'Loading catalog…'
        : progress.phase === 'model' ? 'Downloading model…'
            : progress.loaded === progress.total ? 'Finishing preview…'
                : remaining !== null ? `About ${remaining} ${remaining === 1 ? 'second' : 'seconds'} remaining…`
                    : progress.phase === 'texture' ? 'Loading textures…' : 'Estimating time remaining…'

    return <div role='status' aria-live='polite' className={`absolute inset-0 flex flex-col items-center justify-center gap-1 ${studio ? 'bg-black/20' : 'bg-slate-900/90'} px-4 pr-16 text-center text-white md:gap-3 md:pr-4`}>
        <span aria-hidden='true' className='h-6 w-6 animate-spin rounded-full border-[3px] border-white/25 border-t-white md:h-9 md:w-9' />
        <span className='text-sm font-medium md:text-base'>Loading preview</span>
        {progress.total > 0 && <span className='text-xs tabular-nums md:text-sm'>{progress.loaded.toLocaleString()} / {progress.total.toLocaleString()} triangles loaded</span>}
        <span className='text-xs text-slate-300 md:text-sm'>{detail}</span>
    </div>
}
