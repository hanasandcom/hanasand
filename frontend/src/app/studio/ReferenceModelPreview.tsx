'use client'

import { useEffect, useRef, useState } from 'react'
import PreviewLoading, { type PreviewProgress } from './previewLoading'
import { drawGlb } from './glbPreview'
import { draw, type Building } from './jsonPreview'

export default function ReferenceModelPreview({ model, description }: { model?: { mesh: string, triangles: number }, description: string }) {
    const canvas = useRef<HTMLCanvasElement>(null)
    const [error, setError] = useState(false)
    const [progress, setProgress] = useState<PreviewProgress | null>(null)
    useEffect(() => {
        if (!model || !canvas.current) return
        let disposed = false
        let cleanup = () => {}
        const startedAt = Date.now()
        setError(false)
        setProgress({ phase: 'model', loaded: 0, total: model.triangles, startedAt })
        const ready = (_reset: () => void, dispose: () => void) => { cleanup = dispose }
        const url = `/buildings/${model.mesh}`
        const loading = model.mesh.toLowerCase().endsWith('.glb')
            ? drawGlb(canvas.current, url, () => disposed, () => {}, () => {}, ready)
            : fetch(url).then(response => {
                if (!response.ok) throw new Error('Model unavailable')
                return response.json()
            }).then((data: Building) => {
                if (!disposed && canvas.current) return draw(canvas.current, data, 'buildings', () => disposed, () => {}, (loaded, phase) => {
                    if (!disposed) setProgress({ phase, loaded, total: model.triangles, startedAt })
                }, ready)
            })
        loading.then(() => { if (!disposed) setProgress(null) }).catch(() => { if (!disposed) { setError(true); setProgress(null) } })
        return () => { disposed = true; cleanup() }
    }, [model])
    if (!model) return <div className='grid min-h-48 place-items-center rounded-lg border border-ui-border bg-ui-canvas p-4 text-center text-sm text-ui-secondary'>Matching 3D model not available yet.</div>
    return <div className='relative overflow-hidden rounded-lg border border-ui-border bg-slate-900'>
        <canvas ref={canvas} width={960} height={620} aria-label={`${description} 3D model; drag to rotate, scroll to zoom`} className='block aspect-[48/31] w-full cursor-grab touch-none active:cursor-grabbing' />
        {progress && <PreviewLoading progress={progress} />}
        {error && <p role='alert' className='p-4 text-sm text-red-400'>The 3D model could not be loaded.</p>}
    </div>
}
