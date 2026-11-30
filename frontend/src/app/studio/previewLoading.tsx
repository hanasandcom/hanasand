'use client'

import { useEffect, useState } from 'react'

export type PreviewProgress = {
    phase: 'catalog' | 'model' | 'geometry' | 'texture'
    loaded: number
    total: number
    startedAt: number
}

export default function PreviewLoading({ progress }: { progress: PreviewProgress }) {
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

    return <div role='status' aria-live='polite' className='absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-900/90 px-4 text-center text-white'>
        <span aria-hidden='true' className='h-9 w-9 animate-spin rounded-full border-[3px] border-white/25 border-t-white' />
        <span className='font-medium'>Loading preview</span>
        {progress.total > 0 && <span className='text-sm tabular-nums'>{progress.loaded.toLocaleString()} / {progress.total.toLocaleString()} triangles loaded</span>}
        <span className='text-sm text-slate-300'>{detail}</span>
    </div>
}
