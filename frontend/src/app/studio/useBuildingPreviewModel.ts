'use client'

import { useEffect, useRef, useState } from 'react'
import type { PreviewProgress } from './previewLoading'
import { materialAreas } from './materialAreas'
import type { Building } from './jsonPreview'
import { loadWithFallback } from './previewFallback'
import { modelPath, type Catalog } from './buildingPreviewModels'

type Model = { mesh: string; triangles: number; fallback_mesh?: string }

export default function useBuildingPreviewModel({ catalog, title, catalogReady, artworkReady, model, selectionKey, hasInitialStructureData }: {
    catalog: Catalog
    title: string
    catalogReady: boolean
    artworkReady: boolean
    model?: Model
    selectionKey: string
    hasInitialStructureData: boolean
}) {
    const [moved, setMoved] = useState(false)
    const [areas, setAreas] = useState<Record<string, number> | null>(null)
    const [error, setError] = useState('')
    const [progress, setProgress] = useState<PreviewProgress | null>(() => catalog === 'structures' && hasInitialStructureData ? null : { phase: 'catalog', loaded: 0, total: 0, startedAt: Date.now() })
    const canvas = useRef<HTMLCanvasElement>(null)
    const resetView = useRef<(() => void) | null>(null)
    const modelAssets = useRef(new Map<string, Promise<Building | ArrayBuffer>>())

    const loadModelAsset = (path: string, onDownload?: (loaded: number, total: number) => void): Promise<Building | ArrayBuffer> => {
        const cached = modelAssets.current.get(path)
        if (cached) return cached
        const pending = fetch(path, { priority: 'high' }).then(async response => {
            if (!response.ok) throw new Error('Model unavailable')
            if (!path.toLowerCase().endsWith('.glb')) return response.json()
            if (!response.body) return response.arrayBuffer()
            const total = Number(response.headers.get('content-length')) || 0
            const reader = response.body.getReader()
            const chunks: Uint8Array[] = []
            let loaded = 0
            while (true) {
                const { done, value } = await reader.read()
                if (done) break
                if (value) { chunks.push(value); loaded += value.byteLength; onDownload?.(loaded, total) }
            }
            const data = new Uint8Array(loaded)
            let offset = 0
            for (const chunk of chunks) { data.set(chunk, offset); offset += chunk.byteLength }
            return data.buffer
        }).catch(error => { if (modelAssets.current.get(path) === pending) modelAssets.current.delete(path); throw error })
        modelAssets.current.set(path, pending)
        return pending
    }

    useEffect(() => () => { modelAssets.current.clear() }, [catalog, selectionKey])
    useEffect(() => {
        if (!catalogReady || (catalog === 'buildings' && !artworkReady)) return
        if (!model || !canvas.current) { setError(''); setAreas(null); setProgress(null); return }
        let disposed = false
        let cleanup = () => {}
        setError('')
        setAreas(null)
        setMoved(false)
        const startedAt = Date.now()
        setProgress({ phase: 'model', loaded: 0, total: 0, startedAt })
        const url = modelPath(catalog, model.mesh)
        const ready = (reset: () => void, dispose: () => void) => { resetView.current = reset; cleanup = dispose }
        const loadJson = async (path: string, total: number) => {
            const data = await loadModelAsset(path)
            if (data instanceof ArrayBuffer) throw new Error('Invalid model data')
            if (!disposed) setAreas(materialAreas(data.parts))
            if (disposed || !canvas.current) return
            const { draw } = await import('./jsonPreview')
            if (disposed || !canvas.current) return
            return draw(canvas.current, data, catalog, () => disposed, setMoved, (loaded, phase) => {
                if (!disposed) setProgress({ phase, loaded, total, startedAt })
            }, ready)
        }
        const startGlb = () => loadWithFallback(
            async () => {
                const cached = await loadModelAsset(url, (loaded, total) => {
                    if (!disposed) setProgress({ phase: 'model', loaded, total, startedAt })
                })
                if (!(cached instanceof ArrayBuffer)) throw new Error('Invalid model data')
                if (!disposed) setProgress({ phase: 'geometry', loaded: 0, total: model.triangles, startedAt })
                if (!disposed) {
                    const { drawGlb } = await import('./glbPreview')
                    if (!disposed && canvas.current) await drawGlb(canvas.current, url, () => disposed, setMoved, setAreas, ready, cached, true)
                }
            },
            model.fallback_mesh ? () => loadJson('/' + catalog + '/' + model.fallback_mesh, 0) : undefined,
            () => disposed,
            () => setError('The selected model is unavailable. Showing the older preview instead.'),
        )
        const loading = model.mesh.toLowerCase().endsWith('.glb')
            ? catalog === 'buildings'
                ? new Promise<void>(resolve => window.setTimeout(resolve, 1500)).then(() => disposed ? undefined : startGlb())
                : startGlb()
            : loadJson(url, model.triangles)
        loading.then(() => { if (!disposed) setProgress(null) }).catch(() => { if (!disposed) { setError(title + ' preview could not be rendered.'); setProgress(null) } })
        return () => { disposed = true; cleanup(); resetView.current = null }
    }, [model, catalog, title, catalogReady, artworkReady])

    return { canvas, moved, areas, error, progress, resetView, setError, setProgress }
}
