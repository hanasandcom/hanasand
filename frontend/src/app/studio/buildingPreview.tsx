'use client'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { PieChart, RotateCcw, Search, X } from 'lucide-react'
import PreviewLoading, { type PreviewProgress } from './previewLoading'
import MaterialAreaChart from './materialAreaChart'
import { materialAreas } from './materialAreas'
import { drawGlb } from './glbPreview'
import { draw, type Building } from './jsonPreview'
import { loadWithFallback } from './previewFallback'
import { buildingPath } from '@/utils/buildingPath'
import ArtworkPreview from './artworkPreview'
import useCachedArtwork from './useCachedArtwork'
import usePreviewControlSize from './usePreviewControlSize'
import LevelSelector from './levelSelector'
import BuildingSortMenu from './buildingSortMenu'
import BuildingStats from './buildingStats'
import { groupBuildings, type BuildingSort, type BuildingType } from './buildingSort'
export { default as LevelSelector } from './levelSelector'
import { modelForReference, referenceKeyForArtwork, reviewedReferenceModels } from './referenceModels'
import { shopModelStudies } from './shopModelStudies'
import { bundledStudioBuildings, loadStudioBuildings, studioAssetUrl, type BuildingLevelData } from '@/utils/studioBuildings'
type Variant = { level: number, mesh: string, triangles: number, fallback_mesh?: string }
type Entry = { id: string, name: string, buildingType?: BuildingType, unlockCastleLevel?: number, mesh: string, triangles: number, variants?: Variant[], model_status?: string, materials: string[], features: string[], material_area_m2?: Record<string, number>, joint_count?: number, bounds: { min: number[], max: number[] }, levels?: Record<string, BuildingLevelData> }
type Catalog = 'buildings' | 'characters'
export const levelLabel = (level: number) => level === 0 ? 'Ruins' : `Level ${level}`
export const selectedModel = (entry: Entry, level: number) => entry.variants ? entry.variants.find(variant => variant.level === level) : level === 1 && entry.mesh ? entry : undefined
export const modelPath = (catalog: Catalog, mesh: string) => mesh.startsWith('/api/studio/building-assets/') ? studioAssetUrl(mesh) : `/${catalog}/${mesh}`
const referenceIds: Record<string, string> = { 'air-defense': 'airdefense', 'archer-tower': 'archertower', barracks: 'barracks', boat: 'boat', 'main-castle': 'castle', 'clan-castle': 'clancastle', farm: 'farm', firemites: 'firemites', 'gold-mine': 'goldmine', 'hidden-tesla': 'hiddentesla', inferno: 'inferno', lumberyard: 'lumbermill', marketplace: 'marketplace', 'scout-tower': 'scouttower', townhouse: 'townhouse', wall: 'wall', 'wizard-tower': 'wizardtower', 'x-bow': 'xbow' }
export default function BuildingPreview({ catalog = 'buildings', initialSelected }: { catalog?: Catalog, initialSelected?: string }) {
    const router = useRouter()
    const [entries, setEntries] = useState<Entry[]>(() => catalog === 'buildings' ? bundledStudioBuildings : [])
    const [catalogReady, setCatalogReady] = useState(false)
    const [selected, setSelected] = useState(initialSelected ?? (catalog === 'characters' ? 'ranger' : 'clan-castle'))
    const [selectedLevel, setSelectedLevel] = useState<{ id: string, level: number } | null>(null)
    const [moved, setMoved] = useState(false)
    const [showMaterials, setShowMaterials] = useState(false)
    const [showArtwork, setShowArtwork] = useState(false)
    const [areas, setAreas] = useState<Record<string, number> | null>(null)
    const [searchOpen, setSearchOpen] = useState(false)
    const [sort, setSort] = useState<BuildingSort>('alphabetical')
    const [search, setSearch] = useState('')
    const [error, setError] = useState('')
    const [progress, setProgress] = useState<PreviewProgress | null>({ phase: 'catalog', loaded: 0, total: 0, startedAt: Date.now() })
    const { previewRef, size: controlSize } = usePreviewControlSize()
    const canvas = useRef<HTMLCanvasElement>(null)
    const searchInput = useRef<HTMLInputElement>(null)
    const resetView = useRef<(() => void) | null>(null)
    const modelAssets = useRef(new Map<string, Promise<Building | ArrayBuffer>>())
    const modelTextures = useRef(new Map<string, HTMLImageElement>())
    const singular = catalog === 'characters' ? 'character' : 'building'
    const title = catalog === 'characters' ? 'Characters' : 'Buildings'
    useEffect(() => { if (initialSelected) setSelected(initialSelected) }, [initialSelected])
    useEffect(() => { (catalog === 'buildings' ? loadStudioBuildings() : fetch(`/${catalog}/catalog.json`).then(response => response.json()).then(data => data[catalog])).then(data => { setEntries(data); setCatalogReady(true) }).catch(() => { setError(`${title} catalog could not be loaded.`); setProgress(null) }) }, [catalog, title])
    useEffect(() => { if (searchOpen) searchInput.current?.focus() }, [searchOpen])
    const entry = entries.find(item => item.id === selected)
    const level = entry && selectedLevel?.id === entry.id ? selectedLevel.level : entry?.id === 'clan-castle' ? 0 : 1
    useEffect(() => { if (catalogReady && entry && !entry.mesh) setShowArtwork(true) }, [catalogReady, entry])
    const reference = entry ? referenceIds[entry.id] : undefined
    const stats = entry?.levels?.[String(level)]
    const artworkForLevel = (value: number) => {
        const custom = entry?.levels?.[String(value)]?.artwork
        if (custom) return studioAssetUrl(custom)
        if (entry?.id === 'clan-castle' && value === 0) return '/buildings/reference-sprites/clancastle-ruins-2.webp'
        if (!reference || value < 1) return undefined
        return `/buildings/reference-sprites/${reference}-${value}${entry?.id === 'townhouse' ? '-transparent' : ''}.webp`
    }
    const artwork = artworkForLevel(level)
    const displayArtwork = artwork
    const referenceKey = referenceKeyForArtwork(artwork)
    const reviewedModel = catalog === 'buildings' && referenceKey ? modelForReference(referenceKey, reviewedReferenceModels) : undefined
    const studyModel = catalog === 'buildings' && entry ? shopModelStudies[`${entry.id}-${level}`] : undefined
    const model = catalogReady ? reviewedModel ?? studyModel ?? (entry ? selectedModel(entry, level) : undefined) : undefined
    const cachedArtwork = useCachedArtwork(entry, catalog === 'buildings' && catalogReady, displayArtwork, artworkForLevel)
    const loadModelAsset = (path: string): Promise<Building | ArrayBuffer> => {
        const cached = modelAssets.current.get(path)
        if (cached) return cached
        const pending = fetch(path).then(response => {
            if (!response.ok) throw new Error('Model unavailable')
            return path.toLowerCase().endsWith('.glb') ? response.arrayBuffer() : response.json()
        }).catch(error => { if (modelAssets.current.get(path) === pending) modelAssets.current.delete(path); throw error })
        modelAssets.current.set(path, pending)
        return pending
    }
    useEffect(() => {
        if (!entry || catalog !== 'buildings' || !catalogReady) return
        let active = true
        const variants = (entry.variants ?? []).filter(item => item.mesh !== model?.mesh)
        let index = 0
        const worker = async () => {
            while (active && index < variants.length) {
                const variant = variants[index++]
                const path = modelPath(catalog, variant.mesh)
                try {
                    const data = await loadModelAsset(path)
                    if (!active || data instanceof ArrayBuffer) continue
                    for (const part of data.parts) {
                        if (!part.texture) continue
                        const url = `/buildings/textures/${part.texture}`
                        if (modelTextures.current.has(url)) continue
                        const image = new Image()
                        image.src = url
                        modelTextures.current.set(url, image)
                    }
                } catch { /* A missing prefetch can be retried when selected. */ }
            }
        }
        const timer = setTimeout(() => { void worker(); void worker() }, 300)
        return () => { active = false; clearTimeout(timer) }
    }, [catalog, entry, catalogReady])
    useEffect(() => () => { modelAssets.current.clear(); modelTextures.current.clear() }, [catalog, selected])
    const query = search.trim().toLowerCase()
    const visibleEntries = query ? entries.filter(item => `${item.name} ${item.features.join(' ')}`.toLowerCase().includes(query)) : entries
    const buildingGroups = catalog === 'buildings' ? groupBuildings(visibleEntries, sort) : [{ label: '', entries: visibleEntries }]
    useEffect(() => {
        if (!catalogReady) return
        if (!model || !canvas.current) { setError(''); setAreas(null); setProgress(null); return }
        let disposed = false
        let cleanup = () => {}
        setError('')
        setAreas(null)
        setMoved(false)
        const startedAt = Date.now()
        setProgress({ phase: 'model', loaded: 0, total: model.triangles, startedAt })
        const url = modelPath(catalog, model.mesh)
        const ready = (reset: () => void, dispose: () => void) => { resetView.current = reset; cleanup = dispose }
        const loadJson = (path: string, total: number) => loadModelAsset(path).then(data => {
            if (data instanceof ArrayBuffer) throw new Error('Invalid model data')
            if (!disposed) setAreas(materialAreas(data.parts))
            if (!disposed && canvas.current) return draw(canvas.current, data, catalog, () => disposed, setMoved, (loaded, phase) => {
                if (!disposed) setProgress({ phase, loaded, total, startedAt })
            }, ready)
        })
        const loading = model.mesh.toLowerCase().endsWith('.glb')
            ? loadWithFallback(
                async () => {
                    const cached = await loadModelAsset(url)
                    if (!(cached instanceof ArrayBuffer)) throw new Error('Invalid model data')
                    if (!disposed) await drawGlb(canvas.current!, url, () => disposed, setMoved, setAreas, ready, cached)
                },
                'fallback_mesh' in model && model.fallback_mesh ? () => loadJson('/' + catalog + '/' + model.fallback_mesh, 0) : undefined,
                () => disposed,
                () => setError('The selected model is unavailable. Showing the older preview instead.'),
            )
            : loadJson(url, model.triangles)
        loading.then(() => { if (!disposed) { setProgress(null) } }).catch(() => { if (!disposed) { setError(title + ' preview could not be rendered.'); setProgress(null) } })
        return () => { disposed = true; cleanup(); resetView.current = null }
    }, [model, catalog, title, catalogReady])
    return <section aria-label={`${title} models`} className='grid gap-5 rounded-xl border border-ui-border bg-ui-panel p-4 md:grid-cols-[minmax(12rem,1fr)_minmax(0,2fr)]'>
        <div>
            <div className='mb-3 flex items-center justify-between gap-2'>
                <h2 className='text-xl font-semibold'>{title}</h2>
                <div className='flex items-center gap-1'>
                    <button type='button' onClick={() => { setSearchOpen(value => !value); setSearch('') }} aria-label={searchOpen ? `Close ${singular} search` : `Search ${title.toLowerCase()}`} aria-expanded={searchOpen} aria-controls={`${singular}-search`} className='rounded-md p-2 text-ui-secondary hover:bg-ui-canvas hover:text-ui-primary'>
                        {searchOpen ? <X aria-hidden='true' className='h-4 w-4' /> : <Search aria-hidden='true' className='h-4 w-4' />}
                    </button>
                    {catalog === 'buildings' && <BuildingSortMenu value={sort} onChange={setSort} />}
                </div>
            </div>
            {searchOpen && <input ref={searchInput} id={`${singular}-search`} type='search' value={search} onChange={event => setSearch(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') { setSearchOpen(false); setSearch('') } }} placeholder={`Search ${title.toLowerCase()}`} aria-label={`Search ${title.toLowerCase()}`} className='mb-3 w-full rounded-md border border-ui-border bg-ui-canvas px-3 py-2 text-sm text-ui-primary outline-none focus:border-ui-primary' />}
            <div tabIndex={0} aria-label={`${title} list`} className='grid max-h-48 content-start gap-2 overflow-y-auto pr-1 md:max-h-[32rem]'>{buildingGroups.map(group => <div key={group.label || 'all'} className='grid content-start gap-2'>
                {group.label && <p className='px-1 pt-2 text-xs font-semibold text-ui-secondary'>{group.label}</p>}
                {group.entries.map(item => <button key={item.id} type='button' onClick={() => { setSelected(item.id); setShowArtwork(current => !item.mesh || (current && !!referenceIds[item.id])); if (catalog === 'buildings' && item.id !== selected) router.push(buildingPath(item.name), { scroll: false }) }} aria-pressed={selected === item.id} className={`rounded-lg border px-3 py-3 text-left ${selected === item.id ? 'border-ui-primary bg-ui-primary/10' : 'border-ui-border hover:bg-ui-canvas'}`}>
                    <span className='block font-medium'>{item.name}</span>{catalog === 'characters' && item.mesh && item.triangles > 0 && <span className='text-xs text-slate-500 dark:text-slate-400'>{item.triangles.toLocaleString()} triangles</span>}
                </button>)}
            </div>)}</div>
            {query && visibleEntries.length === 0 && <p className='py-3 text-sm text-ui-secondary'>No {title.toLowerCase()} found.</p>}
        </div>
        <div>
            <div ref={previewRef} style={{ '--preview-control-size': `${controlSize}px` } as React.CSSProperties} className='relative flex min-h-[296px] items-center overflow-hidden rounded-lg border border-ui-border bg-slate-900'>
                <canvas key={model?.mesh ?? 'unavailable'} ref={canvas} width={960} height={620} aria-label={`${entry?.name || title} model preview; drag to rotate, scroll to zoom`} className='block aspect-[48/31] w-full cursor-grab touch-none active:cursor-grabbing' />
                {progress && !showArtwork && <PreviewLoading progress={progress} />}
                {catalogReady && showArtwork && displayArtwork && <ArtworkPreview key={displayArtwork} src={cachedArtwork[displayArtwork] ?? displayArtwork} alt={`${entry?.name}, ${levelLabel(level)} artwork`} />}
                {catalogReady && !showArtwork && entry && !model && <div className='absolute inset-0 grid place-items-center bg-slate-900 p-4 pr-20 text-center text-white'>3D model for this level is not available yet.</div>}
                {!showArtwork && !error && model && reference && (!studyModel || reviewedModel) && (!entry?.model_status || reviewedModel) && <span aria-label={reviewedModel ? 'Reviewed 3D model' : entry?.model_status || 'Existing 3D model'} className='absolute left-3 top-3 rounded bg-slate-900/85 px-2 py-1 text-xs text-white'><span aria-hidden='true' className='md:hidden'>{reviewedModel ? 'Reviewed' : entry?.model_status ? 'Draft' : 'Existing'}</span><span aria-hidden='true' className='hidden md:inline'>{reviewedModel ? 'Reviewed 3D model' : entry?.model_status || 'Existing 3D model'}</span></span>}
                {!showArtwork && !error && studyModel && !reviewedModel && <span className='absolute left-3 top-3 rounded bg-slate-900/85 px-2 py-1 text-xs text-white'>3D model in progress</span>}
                <div className='absolute right-3 top-3 flex items-center gap-1'>
                    {entry && model && <><Link href={modelPath(catalog, model.mesh)} prefetch={false} aria-label={`Open ${entry.name} model file`} style={{ width: Math.round(controlSize * 1.25) }} className='grid h-(--preview-control-size) place-items-center rounded-md border border-white/30 bg-slate-900/85 text-xs font-semibold text-white hover:bg-slate-800'>{model.mesh.toLowerCase().endsWith('.glb') ? 'GLB' : 'JSON'}</Link><Link href={`/${catalog}/catalog.json`} prefetch={false} aria-label={`Read ${title.toLowerCase()} catalog JSON`} style={{ width: Math.round(controlSize * 1.5) }} className='grid h-(--preview-control-size) place-items-center rounded-md border border-white/30 bg-slate-900/85 text-xs font-semibold text-white hover:bg-slate-800'>Catalog</Link></>}
                    {moved && <button type='button' onClick={() => resetView.current?.()} aria-label={`Reset ${singular} view`} title='Reset view' className='grid h-(--preview-control-size) w-(--preview-control-size) place-items-center rounded-md border border-white/30 bg-slate-900/85 text-white hover:bg-slate-800'><RotateCcw aria-hidden='true' className='h-4 w-4' /></button>}
                    {catalog === 'buildings' && <button type='button' onClick={() => setShowMaterials(value => !value)} aria-label={showMaterials ? 'Hide surface materials' : 'Show surface materials'} aria-expanded={showMaterials} aria-controls='surface-materials' title='Surface materials' className='grid h-(--preview-control-size) w-(--preview-control-size) place-items-center rounded-md border border-white/30 bg-slate-900/85 text-white hover:bg-slate-800'><PieChart aria-hidden='true' className='h-4 w-4' /></button>}
                </div>
                {catalog === 'buildings' && entry && <div style={{ top: `calc(16px + ${controlSize}px)` }} className='absolute bottom-3 right-3'><LevelSelector variants={entry.variants ?? (entry.mesh ? [{level: 1, mesh: entry.mesh, triangles: entry.triangles}] : [])} level={level} hasArtwork={!!reference || !!entry.levels} onSelect={level => { setSelectedLevel({ id: entry.id, level }) }} /></div>}
                {catalogReady && artwork && <div role='group' aria-label='Preview type' className='absolute bottom-3 left-3 flex gap-1 rounded-md border border-white/30 bg-slate-900/90 p-1 text-white'>
                    <button type='button' aria-label='Show 3D model' aria-pressed={!showArtwork} onClick={() => setShowArtwork(false)} className={`h-(--preview-control-size) w-(--preview-control-size) rounded text-sm font-semibold ${!showArtwork ? 'bg-white text-slate-900' : 'hover:bg-white/15'}`}>3D</button>
                    <button type='button' aria-label='Show 2D artwork' aria-pressed={showArtwork} onClick={() => setShowArtwork(true)} className={`h-(--preview-control-size) w-(--preview-control-size) rounded text-sm font-semibold ${showArtwork ? 'bg-white text-slate-900' : 'hover:bg-white/15'}`}>2D</button>
                </div>}
            </div>
            {error && <p role='alert' className='mt-2 text-sm text-red-400'>{error}</p>}
            {entry && <>
                {catalog === 'buildings' && <BuildingStats stats={stats} level={level} buildingType={entry.buildingType} buildingId={entry.id} />}
                {catalog === 'characters' && <section aria-label={`${entry.name} features`} className='mt-4'>
                    <h3 className='mb-2 font-semibold'>Features</h3>
                    <ul className='grid gap-2 text-sm sm:grid-cols-2'>{entry.features.map(feature => <li key={feature} className='flex items-start gap-2 rounded-md bg-ui-canvas px-3 py-2'>
                        <span aria-hidden='true' className='mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-ui-primary' />{feature}
                    </li>)}</ul>
                </section>}
                {catalog === 'buildings' && showMaterials && <div id='surface-materials'>{areas ? <MaterialAreaChart areas={areas} /> : <p className='mt-4 text-sm text-ui-secondary'>Surface materials are unavailable while the model loads.</p>}</div>}
                {entry.joint_count && <p className='mt-1 text-sm text-ui-secondary'>{entry.joint_count} animation joints · {entry.materials.join(' · ')}</p>}
            </>}
        </div>
    </section>
}
