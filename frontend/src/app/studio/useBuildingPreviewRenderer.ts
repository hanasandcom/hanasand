'use client'

import { useEffect, useRef, useState } from 'react'
import { materialAreas } from './materialAreas'
import { drawGlb } from './glbPreview'
import { draw, type Building } from './jsonPreview'
import { loadWithFallback } from './previewFallback'
import { modelPath, type Catalog } from './buildingPreviewModels'
import { loadPreviewAsset } from './buildingPreviewAssetLoader'
import type { PreviewProgress } from './previewLoading'

type Model = { mesh: string; triangles: number; fallback_mesh?: string }
type Props = {
    model?: Model
    catalog: Catalog
    title: string
    catalogReady: boolean
    artworkReady: boolean
}

export default function useBuildingPreviewRenderer({
    model,
    catalog,
    title,
    catalogReady,
    artworkReady,
}: Props) {
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const resetView = useRef<(() => void) | null>(null)
    const modelAssets = useRef(new Map<string, Promise<Building | ArrayBuffer>>())
    const [moved, setMoved] = useState(false)
    const [showMaterials, setShowMaterials] = useState(false)
    const [areas, setAreas] = useState<Record<string, number> | null>(null)
    const [error, setError] = useState('')
    const [progress, setProgress] = useState<PreviewProgress | null>({
        phase: 'catalog',
        loaded: 0,
        total: 0,
        startedAt: Date.now(),
    })

    useEffect(() => {
        if (!catalogReady || (catalog === 'buildings' && !artworkReady)) return
        if (!model || !canvasRef.current) {
            setError('')
            setAreas(null)
            setProgress(null)
            return
        }
        let disposed = false
        let cleanup = () => {}
        setError('')
        setAreas(null)
        setMoved(false)
        const startedAt = Date.now()
        setProgress({ phase: 'model', loaded: 0, total: 0, startedAt })
        const url = modelPath(catalog, model.mesh)
        const ready = (reset: () => void, dispose: () => void) => {
            resetView.current = reset
            cleanup = dispose
        }
        const loadJson = (path: string, total: number) =>
            loadPreviewAsset(modelAssets.current, path).then(data => {
                if (data instanceof ArrayBuffer) throw new Error('Invalid model data')
                if (!disposed) setAreas(materialAreas(data.parts))
                if (!disposed && canvasRef.current)
                    return draw(
                        canvasRef.current,
                        data,
                        catalog,
                        () => disposed,
                        setMoved,
                        (loaded, phase) => {
                            if (!disposed) setProgress({ phase, loaded, total, startedAt })
                        },
                        ready,
                    )
            })
        const startGlb = () =>
            loadWithFallback(
                async () => {
                    const cached = await loadPreviewAsset(
                        modelAssets.current,
                        url,
                        (loaded, total) => {
                            if (!disposed)
                                setProgress({ phase: 'model', loaded, total, startedAt })
                        },
                    )
                    if (!(cached instanceof ArrayBuffer))
                        throw new Error('Invalid model data')
                    if (!disposed)
                        setProgress({
                            phase: 'geometry',
                            loaded: 0,
                            total: model.triangles,
                            startedAt,
                        })
                    if (!disposed && canvasRef.current)
                        await drawGlb(
                            canvasRef.current,
                            url,
                            () => disposed,
                            setMoved,
                            setAreas,
                            ready,
                            cached,
                            true,
                        )
                },
                model.fallback_mesh
                    ? () => loadJson('/' + catalog + '/' + model.fallback_mesh, 0)
                    : undefined,
                () => disposed,
                () =>
                    setError(
                        'The selected model is unavailable. Showing the older preview instead.',
                    ),
            )
        const loading = model.mesh.toLowerCase().endsWith('.glb')
            ? catalog === 'buildings'
                ? new Promise<void>(resolve => window.setTimeout(resolve, 1500)).then(() =>
                    disposed ? undefined : startGlb(),
                )
                : startGlb()
            : loadJson(url, model.triangles)
        loading
            .then(() => {
                if (!disposed) setProgress(null)
            })
            .catch(() => {
                if (disposed) return
                setError(`${title} preview could not be rendered.`)
                setProgress(null)
            })
        return () => {
            disposed = true
            cleanup()
            resetView.current = null
        }
    }, [model, catalog, title, catalogReady, artworkReady])

    useEffect(() => () => modelAssets.current.clear(), [catalog, model?.mesh])

    return {
        canvasRef,
        resetView,
        moved,
        setMoved,
        showMaterials,
        setShowMaterials,
        areas,
        error,
        progress,
        setProgress,
        setError,
    }
}

export type BuildingPreviewRenderer = ReturnType<typeof useBuildingPreviewRenderer>
