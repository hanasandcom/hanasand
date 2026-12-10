'use client'

import type { Dispatch, RefObject, SetStateAction } from 'react'
import Link from 'next/link'
import { PieChart, RotateCcw } from 'lucide-react'
import ArtworkPreview from './artworkPreview'
import BuildingPreviewLevelControl from './buildingPreviewLevelControl'
import BuildingPreviewTypeToggle from './buildingPreviewTypeToggle'
import PreviewLoading from './previewLoading'
import type { BuildingPreviewRenderer } from './useBuildingPreviewRenderer'
import { type Catalog, type Entry, levelLabel, modelPath } from './buildingPreviewModels'

type Model = { mesh: string; triangles: number; fallback_mesh?: string }
type Props = {
    previewRef: RefObject<HTMLDivElement | null>;
    controlSize: number;
    model?: Model;
    entry?: Entry;
    title: string;
    singular: string;
    catalog: Catalog;
    renderer: BuildingPreviewRenderer;
    catalogReady: boolean;
    showArtwork: boolean;
    displayArtwork?: string;
    cachedArtwork: Record<string, string>;
    artwork: boolean;
    level: number;
    reference?: string;
    onSelectLevel: Dispatch<SetStateAction<{ id: string; level: number } | null>>;
    onShowArtwork: Dispatch<SetStateAction<boolean>>;
}

export default function BuildingPreviewStage({
    previewRef,
    controlSize,
    model,
    entry,
    title,
    singular,
    catalog,
    renderer,
    catalogReady,
    showArtwork,
    displayArtwork,
    cachedArtwork,
    artwork,
    level,
    reference,
    onSelectLevel,
    onShowArtwork,
}: Props) {
    return (
        <div
            ref={previewRef}
            style={{
                '--preview-control-size': `${controlSize}px`,
                background: 'radial-gradient(ellipse at 50% 42%, #363637 0%, #2b2b2c 52%, #212122 100%)',
            } as React.CSSProperties}
            className='relative flex min-h-74 items-center overflow-hidden rounded-lg border border-ui-border'
        >
            <canvas
                key={model?.mesh ?? 'unavailable'}
                ref={renderer.canvasRef}
                width={960}
                height={620}
                aria-label={`${entry?.name || title} model preview; drag to rotate, scroll to zoom`}
                className='block aspect-48/31 w-full cursor-grab touch-none active:cursor-grabbing'
            />
            {renderer.progress && !showArtwork && <PreviewLoading progress={renderer.progress} studio />}
            {catalogReady && showArtwork && displayArtwork && (
                <ArtworkPreview
                    transparent={catalog === 'buildings' || catalog === 'characters' ||
            catalog === 'structures'}
                    key={displayArtwork}
                    src={cachedArtwork[displayArtwork] ?? displayArtwork}
                    alt={`${entry?.name}, ${
                        catalog === 'characters' || catalog === 'structures' ? 'concept art' : levelLabel(level) + ' artwork'
                    }`}
                />
            )}
            {catalogReady && !showArtwork && entry && !model && (
                <div
                    className={`absolute inset-0 grid place-items-center ${
                        catalog === 'buildings' ? 'bg-black/20' : 'bg-slate-900'
                    } p-4 pr-20 text-center text-white`}
                >
                    3D model for this level is not available yet.
                </div>
            )}
            {!showArtwork && !renderer.error && model && (
                <span
                    aria-label='Reviewed 3D model'
                    className='absolute left-3 top-3 rounded bg-black/30 px-2 py-1 text-xs text-white backdrop-blur-sm'
                >
                    Reviewed 3D model
                </span>
            )}
            <div className='absolute right-3 top-3 flex items-center gap-1'>
                {entry && model && (
                    <>
                        <Link
                            href={modelPath(catalog, model.mesh)}
                            prefetch={false}
                            aria-label={`Open ${entry.name} model file`}
                            style={{ width: Math.round(controlSize * 1.25) }}
                            className={[
                                'grid h-(--preview-control-size) place-items-center rounded-md border border-white/30',
                                'bg-black/30 text-xs font-semibold text-white backdrop-blur-sm hover:bg-white/10',
                            ].join(' ')}
                        >
                            {model.mesh.toLowerCase().endsWith('.glb') ? 'GLB' : 'JSON'}
                        </Link>
                        <Link
                            href={`/${catalog === 'structures' ? 'enemy-structures' : catalog}/catalog.json`}
                            prefetch={false}
                            aria-label={`Read ${title.toLowerCase()} catalog JSON`}
                            style={{ width: Math.round(controlSize * 1.5) }}
                            className={[
                                'grid h-(--preview-control-size) place-items-center rounded-md border border-white/30',
                                'bg-black/30 text-xs font-semibold text-white backdrop-blur-sm hover:bg-white/10',
                            ].join(' ')}
                        >
                            Catalog
                        </Link>
                    </>
                )}
                {renderer.moved && (
                    <button
                        type='button'
                        onClick={() => renderer.resetView.current?.()}
                        aria-label={`Reset ${singular} view`}
                        title='Reset view'
                        className={[
                            'grid h-(--preview-control-size) w-(--preview-control-size) place-items-center rounded-md',
                            'border border-white/30 bg-black/30 text-white backdrop-blur-sm hover:bg-white/10',
                        ].join(' ')}
                    >
                        <RotateCcw aria-hidden='true' className='h-4 w-4' />
                    </button>
                )}
                {(catalog === 'buildings' || catalog === 'structures') && (
                    <button
                        type='button'
                        onClick={() => renderer.setShowMaterials((value) => !value)}
                        aria-label={renderer.showMaterials ? 'Hide surface materials' : 'Show surface materials'}
                        aria-expanded={renderer.showMaterials}
                        aria-controls='surface-materials'
                        title='Surface materials'
                        className={[
                            'grid h-(--preview-control-size) w-(--preview-control-size) place-items-center rounded-md',
                            'border border-white/30 bg-black/30 text-white backdrop-blur-sm hover:bg-white/10',
                        ].join(' ')}
                    >
                        <PieChart aria-hidden='true' className='h-4 w-4' />
                    </button>
                )}
            </div>
            <BuildingPreviewLevelControl
                entry={entry}
                catalog={catalog}
                level={level}
                reference={reference}
                controlSize={controlSize}
                onSelect={(value) => onSelectLevel({ id: entry!.id, level: value })}
            />
            {catalogReady && (
                <BuildingPreviewTypeToggle
                    artwork={!!artwork}
                    showArtwork={showArtwork}
                    onShowArtwork={onShowArtwork}
                />
            )}
        </div>
    )
}
