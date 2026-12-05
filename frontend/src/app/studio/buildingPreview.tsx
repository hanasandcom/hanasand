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
import { modelForReference, referenceKeyForArtwork, reviewedReferenceModels } from './referenceModels'
import { bundledStudioBuildings, loadStudioBuildings, studioAssetUrl, type BuildingLevelData } from '@/utils/studioBuildings'
type Variant = { level: number, mesh: string, triangles: number, fallback_mesh?: string }
type Entry = { id: string, name: string, mesh: string, triangles: number, variants?: Variant[], model_status?: string, materials: string[], features: string[], material_area_m2?: Record<string, number>, joint_count?: number, bounds: { min: number[], max: number[] }, levels?: Record<string, BuildingLevelData> }
type Catalog = 'buildings' | 'characters'
export const levelLabel = (level: number) => level === 0 ? 'Ruins' : `Level ${level}`
export const selectedModel = (entry: Entry, level: number) => entry.variants ? entry.variants.find(variant => variant.level === level) : level === 1 && entry.mesh ? entry : undefined
export const modelPath = (catalog: Catalog, mesh: string) => mesh.startsWith('/api/studio/building-assets/') ? studioAssetUrl(mesh) : `/${catalog}/${mesh}`
const referenceIds: Record<string, string> = { 'air-defense': 'airdefense', 'archer-tower': 'archertower', barracks: 'barracks', boat: 'boat', 'main-castle': 'castle', 'clan-castle': 'clancastle', 'wheat-field': 'farm', firemites: 'firemites', 'gold-mine': 'goldmine', 'hidden-tesla': 'hiddentesla', inferno: 'inferno', lumberyard: 'lumbermill', marketplace: 'marketplace', 'scout-tower': 'scouttower', townhouse: 'townhouse', wall: 'wall', 'wizard-tower': 'wizardtower', 'x-bow': 'xbow' }
export function LevelSelector({ variants, level, onSelect, hasArtwork = false }: { variants: Variant[], level: number, onSelect: (level: number) => void, hasArtwork?: boolean }) {
    const levels = [...new Set([...Array.from({ length: 10 }, (_, index) => index + 1), ...variants.map(variant => variant.level)])].sort((a, b) => a - b)
    return <div role='group' aria-label='Building level' className='flex max-h-full flex-col gap-1 overflow-y-auto rounded-md border border-white/30 bg-slate-900/85 p-1 text-white'>
        {levels.map(value => {
            const variant = variants.find(item => item.level === value)
            return <button key={value} type='button' disabled={!variant && !hasArtwork} aria-label={`${value === 0 ? 'Ruins' : `Level ${value}`}${!variant && !hasArtwork ? ' unavailable' : ''}`} aria-pressed={level === value} onClick={() => onSelect(value)} className={`h-9 w-9 shrink-0 rounded text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-35 ${level === value ? 'bg-white text-slate-900' : 'hover:bg-white/15'}`}>
                {value}
            </button>
        })}
    </div>
}

export default function BuildingPreview({ catalog = 'buildings', initialSelected }: { catalog?: Catalog, initialSelected?: string }) {
    const router = useRouter()
    const [entries, setEntries] = useState<Entry[]>(() => catalog === 'buildings' ? bundledStudioBuildings : [])
    const [selected, setSelected] = useState(initialSelected ?? (catalog === 'characters' ? 'ranger' : 'clan-castle'))
    const [selectedLevel, setSelectedLevel] = useState<{ id: string, level: number } | null>(null)
    const [moved, setMoved] = useState(false)
    const [showMaterials, setShowMaterials] = useState(false)
    const [showArtwork, setShowArtwork] = useState(false)
    const [clanArtwork, setClanArtwork] = useState(0)
    const [areas, setAreas] = useState<Record<string, number> | null>(null)
    const [searchOpen, setSearchOpen] = useState(false)
    const [search, setSearch] = useState('')
    const [error, setError] = useState('')
    const [readyModel, setReadyModel] = useState('')
    const [progress, setProgress] = useState<PreviewProgress | null>({ phase: 'catalog', loaded: 0, total: 0, startedAt: Date.now() })
    const canvas = useRef<HTMLCanvasElement>(null)
    const searchInput = useRef<HTMLInputElement>(null)
    const resetView = useRef<(() => void) | null>(null)
    const modelAssets = useRef(new Map<string, Promise<Building | ArrayBuffer>>())
    const modelTextures = useRef(new Map<string, HTMLImageElement>())
    const singular = catalog === 'characters' ? 'character' : 'building'
    const title = catalog === 'characters' ? 'Characters' : 'Buildings'
    useEffect(() => { if (initialSelected) setSelected(initialSelected) }, [initialSelected])
    useEffect(() => { (catalog === 'buildings' ? loadStudioBuildings() : fetch(`/${catalog}/catalog.json`).then(response => response.json()).then(data => data[catalog])).then(setEntries).catch(() => { setError(`${title} catalog could not be loaded.`); setProgress(null) }) }, [catalog, title])
    useEffect(() => { if (searchOpen) searchInput.current?.focus() }, [searchOpen])
    const entry = entries.find(item => item.id === selected)
    const level = entry && selectedLevel?.id === entry.id ? selectedLevel.level : entry?.id === 'clan-castle' ? 0 : 1
    useEffect(() => { if (entry && !entry.mesh) setShowArtwork(true) }, [entry])
    const reference = entry ? referenceIds[entry.id] : undefined
    const stats = entry?.levels?.[String(level)]
    const artwork = stats?.artwork ? studioAssetUrl(stats.artwork) : (entry?.id === 'clan-castle' && level === 0 ? `/buildings/reference-sprites/clancastle_demolished${clanArtwork === 1 ? '_2' : ''}-0.webp` : entry?.id === 'clan-castle' && level === 1 && clanArtwork > 0 ? `/buildings/reference-sprites/clancastle_demolished${clanArtwork === 2 ? '_2' : ''}-1.webp` : reference && level >= 1 ? `/buildings/reference-sprites/${reference}-${level}.webp` : undefined)
    const displayArtwork = entry?.id === 'townhouse' && artwork && !stats?.artwork ? artwork.replace('.webp', '-transparent.webp') : artwork
    const referenceKey = referenceKeyForArtwork(artwork)
    const reviewedModel = catalog === 'buildings' && referenceKey ? modelForReference(referenceKey, reviewedReferenceModels) : undefined
    const model = reviewedModel ?? (entry && clanArtwork === 0 ? selectedModel(entry, level) : undefined)
    useEffect(() => {
        if (!reference) return
        const images = Array.from({ length: 10 }, (_, index) => {
            const image = new Image()
            image.fetchPriority = 'low'
            image.src = `/buildings/reference-sprites/${reference}-${index + 1}${reference === 'townhouse' ? '-transparent' : ''}.webp`
            return image
        })
        return () => { images.forEach(image => { image.onload = null; image.onerror = null }) }
    }, [reference])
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
        if (!entry || !model || readyModel !== modelPath(catalog, model.mesh)) return
        let active = true
        for (const variant of (entry.variants ?? []).filter(item => item.level === level + 1)) {
            if (model && variant.mesh === model.mesh) continue
            const path = modelPath(catalog, variant.mesh)
            void loadModelAsset(path).then(data => {
                if (!active || data instanceof ArrayBuffer) return
                for (const part of data.parts) {
                    if (!part.texture) continue
                    const url = catalog === 'characters' ? `/characters/${part.texture}` : `/buildings/textures/${part.texture}`
                    if (modelTextures.current.has(url)) continue
                    const image = new Image()
                    image.src = url
                    modelTextures.current.set(url, image)
                }
            }).catch(() => {})
        }
        return () => { active = false }
    }, [catalog, entry, level, model, readyModel])
    useEffect(() => () => { modelAssets.current.clear(); modelTextures.current.clear() }, [catalog, selected])
    const query = search.trim().toLowerCase()
    const visibleEntries = query ? entries.filter(item => `${item.name} ${item.features.join(' ')}`.toLowerCase().includes(query)) : entries
    useEffect(() => {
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
        loading.then(() => { if (!disposed) { setProgress(null); setReadyModel(url) } }).catch(() => { if (!disposed) { setError(title + ' preview could not be rendered.'); setProgress(null) } })
        return () => { disposed = true; cleanup(); resetView.current = null }
    }, [model, catalog, title])
    return <section aria-label={`${title} models`} className='grid gap-5 rounded-xl border border-ui-border bg-ui-panel p-4 md:grid-cols-[minmax(12rem,1fr)_minmax(0,2fr)]'>
        <div>
            <div className='mb-3 flex items-center justify-between gap-2'>
                <h2 className='text-xl font-semibold'>{title}</h2>
                <button type='button' onClick={() => { setSearchOpen(value => !value); setSearch('') }} aria-label={searchOpen ? `Close ${singular} search` : `Search ${title.toLowerCase()}`} aria-expanded={searchOpen} aria-controls={`${singular}-search`} className='rounded-md p-2 text-ui-secondary hover:bg-ui-canvas hover:text-ui-primary'>
                    {searchOpen ? <X aria-hidden='true' className='h-4 w-4' /> : <Search aria-hidden='true' className='h-4 w-4' />}
                </button>
            </div>
            {searchOpen && <input ref={searchInput} id={`${singular}-search`} type='search' value={search} onChange={event => setSearch(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') { setSearchOpen(false); setSearch('') } }} placeholder={`Search ${title.toLowerCase()}`} aria-label={`Search ${title.toLowerCase()}`} className='mb-3 w-full rounded-md border border-ui-border bg-ui-canvas px-3 py-2 text-sm text-ui-primary outline-none focus:border-ui-primary' />}
            <div tabIndex={0} aria-label={`${title} list`} className='grid max-h-48 content-start gap-2 overflow-y-auto pr-1 md:max-h-[32rem]'>{visibleEntries.map(item =>
                <button key={item.id} type='button' onClick={() => { setSelected(item.id); setShowArtwork(current => !item.mesh || (current && !!referenceIds[item.id])); setClanArtwork(0); if (catalog === 'buildings' && item.id !== selected) router.push(buildingPath(item.name), { scroll: false }) }} aria-pressed={selected === item.id} className={`rounded-lg border px-3 py-3 text-left ${selected === item.id ? 'border-ui-primary bg-ui-primary/10' : 'border-ui-border hover:bg-ui-canvas'}`}>
                    <span className='block font-medium'>{item.name}</span>{catalog === 'characters' && item.mesh && item.triangles > 0 && <span className='text-xs text-slate-500 dark:text-slate-400'>{item.triangles.toLocaleString()} triangles</span>}
                </button>)}</div>
            {query && visibleEntries.length === 0 && <p className='py-3 text-sm text-ui-secondary'>No {title.toLowerCase()} found.</p>}
        </div>
        <div>
            <div className='relative overflow-hidden rounded-lg border border-ui-border bg-slate-900'>
                <canvas key={model?.mesh ?? 'unavailable'} ref={canvas} width={960} height={620} aria-label={`${entry?.name || title} model preview; drag to rotate, scroll to zoom`} className='block aspect-[48/31] w-full cursor-grab touch-none active:cursor-grabbing' />
                {progress && model && !showArtwork && (displayArtwork ? <ArtworkPreview key={displayArtwork} src={displayArtwork} alt={`${entry?.name}, ${levelLabel(level)} artwork`} /> : <PreviewLoading progress={progress} />)}
                {showArtwork && displayArtwork && <ArtworkPreview key={displayArtwork} src={displayArtwork} alt={`${entry?.name}, ${levelLabel(level)} artwork`} />}
                {!showArtwork && entry && !model && <div className='absolute inset-0 grid place-items-center bg-slate-900 p-4 pr-20 text-center text-white'>3D model for this level is not available yet.</div>}
                {!showArtwork && !error && model && reference && (!entry?.model_status || reviewedModel) && <span aria-label={reviewedModel ? 'Reviewed 3D model' : entry?.model_status || 'Existing 3D model'} className='absolute left-3 top-3 rounded bg-slate-900/85 px-2 py-1 text-xs text-white'><span aria-hidden='true' className='md:hidden'>{reviewedModel ? 'Reviewed' : entry?.model_status ? 'Draft' : 'Existing'}</span><span aria-hidden='true' className='hidden md:inline'>{reviewedModel ? 'Reviewed 3D model' : entry?.model_status || 'Existing 3D model'}</span></span>}
                <div className={`absolute top-3 flex items-center gap-1 ${catalog === 'buildings' ? 'right-16' : 'right-3'}`}>
                    {entry && model && <><Link href={modelPath(catalog, model.mesh)} prefetch={false} aria-label={`Open ${entry.name} model file`} className='grid h-9 place-items-center rounded-md border border-white/30 bg-slate-900/85 px-2 text-xs font-semibold text-white hover:bg-slate-800'>{model.mesh.toLowerCase().endsWith('.glb') ? 'GLB' : 'JSON'}</Link><Link href={`/${catalog}/catalog.json`} prefetch={false} aria-label={`Read ${title.toLowerCase()} catalog JSON`} className='grid h-9 place-items-center rounded-md border border-white/30 bg-slate-900/85 px-2 text-xs font-semibold text-white hover:bg-slate-800'>Catalog</Link></>}
                    {moved && <button type='button' onClick={() => resetView.current?.()} aria-label={`Reset ${singular} view`} title='Reset view' className='grid h-9 w-9 place-items-center rounded-md border border-white/30 bg-slate-900/85 text-white hover:bg-slate-800'><RotateCcw aria-hidden='true' className='h-4 w-4' /></button>}
                    {catalog === 'buildings' && <button type='button' onClick={() => setShowMaterials(value => !value)} aria-label={showMaterials ? 'Hide surface materials' : 'Show surface materials'} aria-expanded={showMaterials} aria-controls='surface-materials' title='Surface materials' className='grid h-9 w-9 place-items-center rounded-md border border-white/30 bg-slate-900/85 text-white hover:bg-slate-800'><PieChart aria-hidden='true' className='h-4 w-4' /></button>}
                </div>
                {catalog === 'buildings' && entry && <div className='absolute bottom-3 right-3 top-3'><LevelSelector variants={entry.variants ?? (entry.mesh ? [{level: 1, mesh: entry.mesh, triangles: entry.triangles}] : [])} level={level} hasArtwork={!!reference || !!entry.levels} onSelect={level => { setSelectedLevel({ id: entry.id, level }); setClanArtwork(0) }} /></div>}
                {artwork && <div role='group' aria-label='Preview type' className='absolute bottom-3 left-3 flex gap-1 rounded-md border border-white/30 bg-slate-900/90 p-1 text-white'>
                    <button type='button' aria-label='Show 3D model' aria-pressed={!showArtwork} onClick={() => setShowArtwork(false)} className={`min-h-9 rounded px-3 text-sm font-semibold ${!showArtwork ? 'bg-white text-slate-900' : 'hover:bg-white/15'}`}>3D</button>
                    <button type='button' aria-label='Show 2D artwork' aria-pressed={showArtwork} onClick={() => setShowArtwork(true)} className={`min-h-9 rounded px-3 text-sm font-semibold ${showArtwork ? 'bg-white text-slate-900' : 'hover:bg-white/15'}`}>2D</button>
                    {entry?.id === 'clan-castle' && level <= 1 && (level === 0 ? [0, 1] : [0, 1, 2]).map(value => <button key={value} type='button' aria-label={`${showArtwork ? 'Artwork' : 'Variant'} ${value + 1}`} aria-pressed={clanArtwork === value} onClick={() => setClanArtwork(value)} className={`min-h-9 rounded px-2 text-sm ${clanArtwork === value ? 'bg-white text-slate-900' : 'hover:bg-white/15'}`}>{value + 1}</button>)}
                </div>}
            </div>
            {error && <p role='alert' className='mt-2 text-sm text-red-400'>{error}</p>}
            {entry && <>            {catalog === 'buildings' && <dl className='mt-4 grid grid-cols-2 gap-3 rounded-lg border border-ui-border bg-ui-canvas p-3 text-sm sm:grid-cols-3 lg:grid-cols-5'>
                <div><dt className='text-ui-secondary'>Level</dt><dd className='mt-1 font-semibold'>{level}</dd></div>
                <div><dt className='text-ui-secondary'>Hitpoints</dt><dd className='mt-1 font-semibold'>{stats?.hitpoints ?? 'Unavailable'}</dd></div>
                <div><dt className='text-ui-secondary'>Resource production</dt><dd className='mt-1 font-semibold'>{stats?.production ?? 'Unavailable'}</dd></div>
                <div><dt className='text-ui-secondary'>Upgrade cost</dt><dd className='mt-1 font-semibold'>{stats?.upgradeCost ?? 'Unavailable'}</dd></div>
                <div><dt className='text-ui-secondary'>Upgrade time</dt><dd className='mt-1 font-semibold'>{stats?.upgradeTime ?? 'Unavailable'}</dd></div>
            </dl>}
            {catalog === 'characters' && <section aria-label={`${entry.name} features`} className='mt-4'>
                <h3 className='mb-2 font-semibold'>Features</h3>
                <ul className='grid gap-2 text-sm sm:grid-cols-2'>{entry.features.map(feature => <li key={feature} className='flex items-start gap-2 rounded-md bg-ui-canvas px-3 py-2'>
                    <span aria-hidden='true' className='mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-ui-primary' />{feature}
                </li>)}</ul>
            </section>}
            {catalog === 'buildings' && showMaterials && <div id='surface-materials'>{areas ? <MaterialAreaChart areas={areas} /> : <p className='mt-4 text-sm text-ui-secondary'>Surface materials are unavailable while the model loads.</p>}</div>}
            {entry.joint_count && <p className='mt-1 text-sm text-ui-secondary'>{entry.joint_count} animation joints · {entry.materials.join(' · ')}</p>}</>}
        </div>
    </section>
}

