'use client'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import NextImage from 'next/image'
import thumbnailManifest from '../../../public/buildings/thumbnails/manifest.json'
import { useRouter } from 'next/navigation'
import { Heart, MapPin, PieChart, RotateCcw, Search, Sparkles, Swords, Target, X } from 'lucide-react'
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
import { bundledStudioBuildings, getCachedStudioBuildings, loadStudioBuildings, studioAssetUrl, type BuildingLevelData } from '@/utils/studioBuildings'
type Variant = { level: number, mesh: string, triangles: number, fallback_mesh?: string }
type Entry = { id: string, name: string, buildingType?: BuildingType, unlockCastleLevel?: number, mesh: string, triangles: number, variants?: Variant[], model_status?: string, materials: string[], features: string[], biome?: string, artwork?: string, thumbnail?: string, textureMaps?: string[], combat?: { hitpoints: number | null, damage_per_round: number | null, damage_type: 'single' | 'splash' | null }, material_area_m2?: Record<string, number>, joint_count?: number, bounds: { min: number[], max: number[] }, levels?: Record<string, BuildingLevelData> }
type Catalog = 'buildings' | 'characters' | 'structures'
export const levelLabel = (level: number) => level === 0 ? 'Ruins' : `Level ${level}`
export const selectedModel = (entry: Entry, level: number) => entry.variants ? entry.variants.find(variant => variant.level === level) : level === 1 && entry.mesh ? entry : undefined
export const modelPath = (catalog: Catalog, mesh: string) => mesh.startsWith('/api/studio/building-assets/') ? studioAssetUrl(mesh) : `/${catalog === 'structures' ? 'enemy-structures' : catalog}/${mesh}`
const referenceIds: Record<string, string> = { 'air-defense': 'airdefense', 'archer-tower': 'archertower', barracks: 'barracks', boat: 'boat', 'main-castle': 'castle', 'clan-castle': 'clancastle', farm: 'farm', firemites: 'firemites', 'gold-mine': 'goldmine', 'hidden-tesla': 'hiddentesla', inferno: 'inferno', lumberyard: 'lumbermill', marketplace: 'marketplace', 'scout-tower': 'scouttower', townhouse: 'townhouse', wall: 'wall', 'wizard-tower': 'wizardtower', 'x-bow': 'xbow' }
const thumbnails: Record<string, string> = thumbnailManifest
function buildingThumbnail(entry: Entry): string | undefined {
    const artwork = entry.levels?.['10']?.artwork ?? entry.levels?.['1']?.artwork
    if (!artwork) return undefined
    const cached = thumbnails[artwork]
    if (cached) return cached
    const id = artwork.match(/^\/api\/studio\/building-assets\/([0-9a-f-]+\.(?:png|webp|jpg))$/i)?.[1]
    return id ? `/api/studio/building-thumbnails/${id}` : undefined
}
export default function BuildingPreview({ catalog = 'buildings', initialSelected, onlyIds, showList = true }: { catalog?: Catalog, initialSelected?: string, onlyIds?: string[], showList?: boolean }) {
    const router = useRouter()
    const [entries, setEntries] = useState<Entry[]>(() => catalog === 'buildings' ? bundledStudioBuildings : [])
    const [catalogReady, setCatalogReady] = useState(false)
    const [selected, setSelected] = useState(initialSelected ?? (catalog === 'characters' ? 'ranger' : catalog === 'structures' ? 'reef-bastion' : 'clan-castle'))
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
    const singular = catalog === 'characters' ? 'character' : catalog === 'structures' ? 'structure' : 'building'
    const title = catalog === 'characters' ? 'Characters' : catalog === 'structures' ? 'Structures' : 'Buildings'
    useEffect(() => { if (initialSelected) setSelected(initialSelected) }, [initialSelected])
    useEffect(() => {
        let active = true
        setError('')
        if (catalog === 'buildings') {
            const cached = getCachedStudioBuildings()
            if (cached?.length) { setEntries(cached); setCatalogReady(true) }
            void loadStudioBuildings().then(data => {
                if (active) { setEntries(data); setCatalogReady(true) }
            }).catch(() => {
                if (active) { setError(`${title} catalog could not be loaded.`); setProgress(null) }
            })
        } else {
            const path = catalog === 'structures' ? '/enemy-structures/catalog.json' : `/${catalog}/catalog.json`
            void fetch(path).then(response => response.json()).then(data => {
                const source = catalog === 'structures' ? data.structures : data[catalog]
                const mapped = catalog === 'structures' ? source.map((item: { slug: string, name: string, mesh: string, triangles: number, materials?: string[], biome?: string, role?: string, concept?: string, preview?: string, preview_webp?: string, texture_maps?: string[] }) => ({
                    id: item.slug, name: item.name, mesh: item.mesh, triangles: item.triangles,
                    materials: item.materials ?? [], features: [item.biome, item.role].filter((value): value is string => !!value), biome: item.biome,
                    artwork: item.concept, thumbnail: item.preview_webp ?? item.preview, textureMaps: item.texture_maps, bounds: { min: [-8, 0, -8], max: [8, 12, 8] },
                })) : source
                if (active) { setEntries(mapped); setCatalogReady(true) }
            }).catch(() => {
                if (active) { setError(`${title} catalog could not be loaded.`); setProgress(null) }
            })
        }
        return () => { active = false }
    }, [catalog, title])
    useEffect(() => { if (searchOpen) searchInput.current?.focus() }, [searchOpen])
    const catalogEntries = onlyIds?.length ? entries.filter(item => onlyIds.includes(item.id)) : catalog === 'buildings' ? entries.filter(item => item.buildingType !== 'decoration') : entries
    const entry = catalogEntries.find(item => item.id === selected)
    const level = entry && selectedLevel?.id === entry.id ? selectedLevel.level : entry?.id === 'clan-castle' ? 0 : 1
    useEffect(() => { if (catalogReady && entry && !entry.mesh) setShowArtwork(true) }, [catalogReady, entry])
    const reference = entry ? referenceIds[entry.id] : undefined
    const stats = entry?.levels?.[String(level)]
    const artworkForLevel = (value: number) => {
        if (catalog === 'characters' || catalog === 'structures') return value === 1 ? entry?.artwork : undefined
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
    const model = catalogReady ? reviewedModel ?? (entry ? selectedModel(entry, level) : undefined) : undefined
    const cachedArtwork = useCachedArtwork(entry, catalog === 'buildings' && catalogReady, displayArtwork, artworkForLevel)
    const artworkReady = !displayArtwork || !!cachedArtwork[displayArtwork]
    const loadModelAsset = (path: string): Promise<Building | ArrayBuffer> => {
        const cached = modelAssets.current.get(path)
        if (cached) return cached
        const pending = fetch(path, { priority: 'low' }).then(response => {
            if (!response.ok) throw new Error('Model unavailable')
            return path.toLowerCase().endsWith('.glb') ? response.arrayBuffer() : response.json()
        }).catch(error => { if (modelAssets.current.get(path) === pending) modelAssets.current.delete(path); throw error })
        modelAssets.current.set(path, pending)
        return pending
    }
    useEffect(() => () => { modelAssets.current.clear() }, [catalog, selected])
    const query = search.trim().toLowerCase()
    const visibleEntries = query ? catalogEntries.filter(item => `${item.name} ${item.features.join(' ')}`.toLowerCase().includes(query)) : catalogEntries
    const buildingGroups = catalog === 'buildings' ? groupBuildings(visibleEntries, sort) : [{ label: '', entries: visibleEntries }]
    const thumbnailOrder = new Map(buildingGroups.flatMap(group => group.entries).map((item, index) => [item.id, index]))
    useEffect(() => {
        if (!catalogReady || (catalog === 'buildings' && !artworkReady)) return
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
        const startGlb = () => loadWithFallback(
            async () => {
                const cached = await loadModelAsset(url)
                if (!(cached instanceof ArrayBuffer)) throw new Error('Invalid model data')
                await new Promise<void>(resolve => {
                    const requestIdle = (window as Window & { requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number }).requestIdleCallback
                    if (requestIdle) requestIdle(() => resolve(), { timeout: 5000 })
                    else window.setTimeout(resolve, 1000)
                })
                if (!disposed) await drawGlb(canvas.current!, url, () => disposed, setMoved, setAreas, ready, cached, catalog === 'buildings' || catalog === 'structures')
            },
            'fallback_mesh' in model && model.fallback_mesh ? () => loadJson('/' + catalog + '/' + model.fallback_mesh, 0) : undefined,
            () => disposed,
            () => setError('The selected model is unavailable. Showing the older preview instead.'),
        )
        const loading = model.mesh.toLowerCase().endsWith('.glb')
            ? catalog === 'buildings'
                ? new Promise<void>(resolve => window.setTimeout(resolve, 1500)).then(() => disposed ? undefined : startGlb())
                : startGlb()
            : loadJson(url, model.triangles)
        loading.then(() => { if (!disposed) { setProgress(null) } }).catch(() => { if (!disposed) { setError(title + ' preview could not be rendered.'); setProgress(null) } })
        return () => { disposed = true; cleanup(); resetView.current = null }
    }, [model, catalog, title, catalogReady, artworkReady])
    return <section aria-label={`${title} models`} className={`grid gap-5 rounded-xl border border-ui-border bg-ui-panel p-4 ${showList ? 'md:grid-cols-[minmax(12rem,1fr)_minmax(0,2fr)]' : 'md:grid-cols-1'}`}>
        {showList && <>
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
                <div tabIndex={0} aria-label={`${title} list`} className='grid max-h-48 content-start gap-2 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:max-h-[32rem]'>{buildingGroups.map(group => <div key={group.label || 'all'} className='grid content-start gap-2'>
                    {group.label && <p className='px-1 pt-2 text-xs font-semibold text-ui-secondary'>{group.label}</p>}
                    {group.entries.map(item => {
                        const thumbnail = catalog === 'buildings' && catalogReady ? buildingThumbnail(item) : catalog === 'structures' ? item.thumbnail ?? item.artwork : undefined
                        const order = thumbnailOrder.get(item.id) ?? Number.MAX_SAFE_INTEGER
                        return <button key={item.id} type='button' onClick={() => { setSelected(item.id); setShowArtwork(current => !item.mesh || (current && !!referenceIds[item.id])); if (catalog === 'buildings' && item.id !== selected) router.push(buildingPath(item.name), { scroll: false }); if (catalog === 'structures' && item.id !== selected) router.push(`/studio/enemies/structures/${item.id}`, { scroll: false }) }} aria-pressed={selected === item.id} className={`rounded-lg border px-2.5 py-1.5 text-left ${selected === item.id ? 'border-ui-primary bg-ui-primary/10' : 'border-ui-border hover:bg-ui-canvas'}`}>
                            <span className='flex items-center justify-between gap-2'><span><span className='block font-medium'>{item.name}</span>{catalog === 'characters' && item.mesh && item.triangles > 0 && <span className='text-xs text-slate-500 dark:text-slate-400'>{item.triangles.toLocaleString()} triangles</span>}</span>{thumbnail && <NextImage src={thumbnail} alt='' aria-hidden='true' width={48} height={48} unoptimized loading={order < 4 ? 'eager' : 'lazy'} fetchPriority={order < 2 ? 'high' : order < 4 ? 'auto' : 'low'} className='h-12 w-12 shrink-0 object-contain' />}</span>
                        </button>
                    })}
                </div>)}</div>
                {query && visibleEntries.length === 0 && <p className='py-3 text-sm text-ui-secondary'>No {title.toLowerCase()} found.</p>}
            </div>
        </>}
        <div>
            <div ref={previewRef} style={{ '--preview-control-size': `${controlSize}px`, background: catalog === 'buildings' || catalog === 'structures' ? 'radial-gradient(ellipse at 50% 42%, #363637 0%, #2b2b2c 52%, #212122 100%)' : undefined } as React.CSSProperties} className='relative flex min-h-[296px] items-center overflow-hidden rounded-lg border border-ui-border bg-slate-900'>
                <canvas key={model?.mesh ?? 'unavailable'} ref={canvas} width={960} height={620} aria-label={`${entry?.name || title} model preview; drag to rotate, scroll to zoom`} className='block aspect-[48/31] w-full cursor-grab touch-none active:cursor-grabbing' />
                {progress && !showArtwork && <PreviewLoading progress={progress} studio={catalog === 'buildings' || catalog === 'structures'} />}
                {catalogReady && showArtwork && displayArtwork && <ArtworkPreview transparent={catalog === 'buildings' || catalog === 'characters' || catalog === 'structures'} key={displayArtwork} src={cachedArtwork[displayArtwork] ?? displayArtwork} alt={`${entry?.name}, ${catalog === 'characters' || catalog === 'structures' ? 'concept art' : levelLabel(level) + ' artwork'}`} />}
                {catalogReady && !showArtwork && entry && !model && <div className={`absolute inset-0 grid place-items-center ${catalog === 'buildings' ? 'bg-black/20' : 'bg-slate-900'} p-4 pr-20 text-center text-white`}>3D model for this level is not available yet.</div>}
                {!showArtwork && !error && model && reviewedModel && <span aria-label='Reviewed 3D model' className='absolute left-3 top-3 rounded bg-black/30 backdrop-blur-sm px-2 py-1 text-xs text-white'>Reviewed 3D model</span>}
                <div className='absolute right-3 top-3 flex items-center gap-1'>
                    {entry && model && <><Link href={modelPath(catalog, model.mesh)} prefetch={false} aria-label={`Open ${entry.name} model file`} style={{ width: Math.round(controlSize * 1.25) }} className='grid h-(--preview-control-size) place-items-center rounded-md border border-white/30 bg-black/30 backdrop-blur-sm text-xs font-semibold text-white hover:bg-white/10'>{model.mesh.toLowerCase().endsWith('.glb') ? 'GLB' : 'JSON'}</Link><Link href={`/${catalog === 'structures' ? 'enemy-structures' : catalog}/catalog.json`} prefetch={false} aria-label={`Read ${title.toLowerCase()} catalog JSON`} style={{ width: Math.round(controlSize * 1.5) }} className='grid h-(--preview-control-size) place-items-center rounded-md border border-white/30 bg-black/30 backdrop-blur-sm text-xs font-semibold text-white hover:bg-white/10'>Catalog</Link></>}
                    {moved && <button type='button' onClick={() => resetView.current?.()} aria-label={`Reset ${singular} view`} title='Reset view' className='grid h-(--preview-control-size) w-(--preview-control-size) place-items-center rounded-md border border-white/30 bg-black/30 backdrop-blur-sm text-white hover:bg-white/10'><RotateCcw aria-hidden='true' className='h-4 w-4' /></button>}
                    {(catalog === 'buildings' || catalog === 'structures') && <button type='button' onClick={() => setShowMaterials(value => !value)} aria-label={showMaterials ? 'Hide surface materials' : 'Show surface materials'} aria-expanded={showMaterials} aria-controls='surface-materials' title='Surface materials' className='grid h-(--preview-control-size) w-(--preview-control-size) place-items-center rounded-md border border-white/30 bg-black/30 backdrop-blur-sm text-white hover:bg-white/10'><PieChart aria-hidden='true' className='h-4 w-4' /></button>}
                </div>
                {catalog === 'buildings' && entry && !(entry.buildingType === 'decoration' && (entry.variants?.length ?? 0) < 2) && <div style={{ top: `calc(16px + ${controlSize}px)` }} className='absolute bottom-3 right-3'><LevelSelector variants={entry.variants ?? (entry.mesh ? [{level: 1, mesh: entry.mesh, triangles: entry.triangles}] : [])} level={level} hasArtwork={!!reference || Object.keys(entry.levels ?? {}).some(value => Number(value) > 1)} onSelect={level => { setSelectedLevel({ id: entry.id, level }) }} /></div>}
                {catalogReady && artwork && <div role='group' aria-label='Preview type' className='absolute bottom-3 left-3 flex gap-1 rounded-md border border-white/30 bg-black/30 backdrop-blur-sm p-1 text-white'>
                    <button type='button' aria-label='Show 3D model' aria-pressed={!showArtwork} onClick={() => setShowArtwork(false)} className={`h-(--preview-control-size) w-(--preview-control-size) rounded text-sm font-semibold ${!showArtwork ? 'bg-white text-neutral-900' : 'hover:bg-white/15'}`}>3D</button>
                    <button type='button' aria-label='Show 2D artwork' aria-pressed={showArtwork} onClick={() => setShowArtwork(true)} className={`h-(--preview-control-size) w-(--preview-control-size) rounded text-sm font-semibold ${showArtwork ? 'bg-white text-neutral-900' : 'hover:bg-white/15'}`}>2D</button>
                </div>}
            </div>
            {error && <p role='alert' className='mt-2 text-sm text-red-400'>{error}</p>}
            {entry && <>
                {catalog === 'buildings' && <BuildingStats stats={stats} loading={!catalogReady || (!!model && progress !== null)} level={level} buildingType={entry.buildingType} buildingId={entry.id} />}
                {catalog === 'structures' && <p className='mt-4 text-sm text-ui-secondary'>{entry.triangles.toLocaleString()} triangles · {entry.materials.length} PBR {entry.materials.length === 1 ? 'material' : 'materials'} · {(entry.textureMaps?.length ? entry.textureMaps : ['base color', 'roughness', 'normal', 'ambient occlusion']).join(', ')} maps</p>}
                {catalog === 'characters' && entry.biome && <section aria-label={`${entry.name} combat details`} className='mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4'>
                    <div className='flex min-w-0 items-center gap-2 rounded-md bg-ui-canvas px-3 py-2'>
                        <MapPin aria-hidden='true' className='h-4 w-4 shrink-0 text-ui-secondary' />
                        <span className='min-w-0'><span className='block text-xs text-ui-secondary'>Biome</span><span className='block truncate text-sm text-ui-primary'>{entry.biome}</span></span>
                    </div>
                    <div className='flex min-w-0 items-center gap-2 rounded-md bg-ui-canvas px-3 py-2'>
                        <Heart aria-hidden='true' className='h-4 w-4 shrink-0 text-ui-secondary' />
                        <span className='min-w-0'><span className='block text-xs text-ui-secondary'>HP</span><span className='block text-sm text-ui-primary'>{entry.combat?.hitpoints ?? 'Not specified'}</span></span>
                    </div>
                    <div className='flex min-w-0 items-center gap-2 rounded-md bg-ui-canvas px-3 py-2'>
                        <Swords aria-hidden='true' className='h-4 w-4 shrink-0 text-ui-secondary' />
                        <span className='min-w-0'><span className='block text-xs text-ui-secondary'>Damage / round</span><span className='block text-sm text-ui-primary'>{entry.combat?.damage_per_round ?? 'Not specified'}</span></span>
                    </div>
                    <div className='flex min-w-0 items-center gap-2 rounded-md bg-ui-canvas px-3 py-2'>
                        {entry.combat?.damage_type === 'splash' ? <Sparkles aria-hidden='true' className='h-4 w-4 shrink-0 text-ui-secondary' /> : <Target aria-hidden='true' className='h-4 w-4 shrink-0 text-ui-secondary' />}
                        <span className='min-w-0'><span className='block text-xs text-ui-secondary'>Damage type</span><span className='block text-sm text-ui-primary'>{entry.combat?.damage_type === 'splash' ? 'Splash' : entry.combat?.damage_type === 'single' ? 'Single target' : 'Not specified'}</span></span>
                    </div>
                </section>}
                {(catalog === 'buildings' || catalog === 'structures') && showMaterials && <div id='surface-materials'>{areas ? <MaterialAreaChart areas={areas} /> : <p className='mt-4 text-sm text-ui-secondary'>Surface materials are unavailable while the model loads.</p>}</div>}
                {entry.joint_count ? <p className='mt-1 text-sm text-ui-secondary'>{entry.joint_count} animation joints · {entry.materials.join(' · ')}</p> : null}
            </>}
        </div>
    </section>
}
