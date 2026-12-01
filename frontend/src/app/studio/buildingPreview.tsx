'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { PieChart, RotateCcw, Search, X } from 'lucide-react'
import PreviewLoading, { type PreviewProgress } from './previewLoading'
import MaterialAreaChart from './materialAreaChart'
import { materialAreas } from './materialAreas'
import { drawGlb } from './glbPreview'
import { buildingPath } from '@/utils/buildingPath'

type Variant = { level: number, mesh: string, triangles: number }
type Entry = { id: string, name: string, mesh: string, triangles: number, variants?: Variant[], materials: string[], features: string[], material_area_m2?: Record<string, number>, joint_count?: number, bounds: { min: number[], max: number[] } }
type Part = { material: string, texture: string | null, base_color?: number[], metallic?: number, roughness?: number, double_sided?: boolean, vertices: number[][], indices: number[] }
type Building = { parts: Part[], bounds: { min: number[], max: number[] } }
type Catalog = 'buildings' | 'characters'

const DEFAULT_YAW = 0.55

export const levelLabel = (level: number) => ({ 1: 'Ruins', 2: 'Repaired', 3: 'Upgraded' }[level] ?? `Level ${level}`)
export const selectedModel = (entry: Entry, level: number) => entry.variants?.find(variant => variant.level === level) ?? entry.variants?.find(variant => variant.level === 1) ?? entry

export function LevelSelector({ variants, level, onSelect }: { variants: Variant[], level: number, onSelect: (level: number) => void }) {
    return <div role='group' aria-label='Building level' className='mt-3 flex flex-wrap gap-2'>
        {variants.map(variant => <button key={variant.level} type='button' aria-pressed={level === variant.level} onClick={() => onSelect(variant.level)} className={`rounded-md border px-3 py-1.5 text-sm ${level === variant.level ? 'border-ui-primary bg-ui-primary/10' : 'border-ui-border hover:bg-ui-canvas'}`}>
            {levelLabel(variant.level)} <span className='text-ui-secondary'>· {variant.triangles.toLocaleString()} triangles</span>
        </button>)}
    </div>
}

async function draw(canvas: HTMLCanvasElement, building: Building, catalog: Catalog, cancelled: () => boolean, onMoved: (moved: boolean) => void, onProgress: (loaded: number, phase: PreviewProgress['phase']) => void, onReady: (reset: () => void, dispose: () => void) => void) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
    renderer.setSize(canvas.width, canvas.height, false)
    renderer.setClearColor(0x202b39)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    const scene = new THREE.Scene()
    scene.add(new THREE.AmbientLight(0xffffff, 2.1))
    const sun = new THREE.DirectionalLight(0xffffff, 2.7)
    sun.position.set(-5, 10, 7)
    scene.add(sun)
    const center = new THREE.Vector3(...building.bounds.min.map((n, i) => (n + building.bounds.max[i]) / 2) as [number, number, number])
    const size = new THREE.Vector3(...building.bounds.min.map((n, i) => building.bounds.max[i] - n) as [number, number, number])
    const radius = Math.max(size.x, size.y, size.z) * (catalog === 'characters' ? 1.8 : size.y < 1.5 ? 1.45 : 2.0)
    const camera = new THREE.PerspectiveCamera(39, canvas.width / canvas.height, 0.1, 200)
    const yaw = catalog === 'characters' ? 0.25 : DEFAULT_YAW
    camera.position.set(center.x + Math.sin(yaw) * radius, center.y + radius * (catalog === 'characters' ? 0.25 : 0.65), center.z + (catalog === 'characters' ? 1 : -1) * Math.cos(yaw) * radius)
    camera.lookAt(center)
    const defaultPosition = camera.position.clone()
    const controls = new OrbitControls(camera, canvas)
    controls.target.copy(center)
    controls.enablePan = false
    controls.minDistance = radius * 0.55
    controls.maxDistance = radius * 2.5
    controls.maxPolarAngle = Math.PI - 0.08
    controls.update()
    controls.saveState()
    const render = () => {
        if (cancelled()) return
        renderer.render(scene, camera)
        onMoved(camera.position.distanceToSquared(defaultPosition) > 0.0001)
    }
    controls.addEventListener('change', render)
    const loader = new THREE.TextureLoader()
    const textures = new Map<string, THREE.Texture>()
    const dispose = () => {
        controls.removeEventListener('change', render)
        controls.dispose()
        scene.traverse(object => {
            if (object instanceof THREE.Mesh) {
                object.geometry.dispose()
                if (object.material instanceof THREE.Material) object.material.dispose()
            }
        })
        textures.forEach(texture => texture.dispose())
        renderer.dispose()
    }
    onReady(() => controls.reset(), dispose)
    try {
        let loaded = 0
        for (const part of building.parts) {
            if (cancelled()) return
            const geometry = new THREE.BufferGeometry()
            const positions = new Float32Array(part.vertices.length * 3)
            const normals = new Float32Array(part.vertices.length * 3)
            const uvs = new Float32Array(part.vertices.length * 2)
            const colors = new Float32Array(part.vertices.length * 3)
            part.vertices.forEach((v, i) => {
                positions.set(v.slice(0, 3), i * 3)
                normals.set(v.slice(3, 6), i * 3)
                uvs.set(v.slice(6, 8), i * 2)
                colors.set(v.slice(8, 11), i * 3)
            })
            geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
            geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
            geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
            geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
            geometry.setIndex(part.indices)
            let texture = part.texture ? textures.get(part.texture) : undefined
            if (part.texture && !texture) {
                onProgress(loaded, 'texture')
                const textureUrl = catalog === 'characters' ? `/characters/${part.texture}` : `/buildings/textures/${part.texture}`
                texture = await loader.loadAsync(textureUrl)
                if (cancelled()) { texture.dispose(); return }
                texture.wrapS = texture.wrapT = THREE.RepeatWrapping
                if (catalog === 'characters') texture.flipY = false
                texture.needsUpdate = true
                texture.colorSpace = THREE.SRGBColorSpace
                textures.set(part.texture, texture)
            }
            const material = new THREE.MeshStandardMaterial({
                map: texture ?? null, vertexColors: true, side: part.double_sided === false ? THREE.FrontSide : THREE.DoubleSide,
                color: part.base_color ? new THREE.Color().setRGB(part.base_color[0], part.base_color[1], part.base_color[2]) : 0xffffff,
                roughness: part.roughness ?? 0.9, metalness: part.metallic ?? 0,
                alphaTest: part.material === 'foliage' ? 0.28 : 0,
                transparent: part.material === 'fire',
            })
            scene.add(new THREE.Mesh(geometry, material))
            loaded += part.indices.length / 3
            onProgress(loaded, 'geometry')
        }
        render()
    } catch (error) {
        if (!cancelled()) throw error
    }
}

export default function BuildingPreview({ catalog = 'buildings', initialSelected }: { catalog?: Catalog, initialSelected?: string }) {
    const router = useRouter()
    const [entries, setEntries] = useState<Entry[]>([])
    const [selected, setSelected] = useState(initialSelected ?? (catalog === 'characters' ? 'ranger' : 'keep'))
    const [selectedLevel, setSelectedLevel] = useState<{ id: string, level: number } | null>(null)
    const [moved, setMoved] = useState(false)
    const [showMaterials, setShowMaterials] = useState(false)
    const [areas, setAreas] = useState<Record<string, number> | null>(null)
    const [searchOpen, setSearchOpen] = useState(false)
    const [search, setSearch] = useState('')
    const [error, setError] = useState('')
    const [progress, setProgress] = useState<PreviewProgress | null>({ phase: 'catalog', loaded: 0, total: 0, startedAt: Date.now() })
    const canvas = useRef<HTMLCanvasElement>(null)
    const searchInput = useRef<HTMLInputElement>(null)
    const resetView = useRef<(() => void) | null>(null)
    const singular = catalog === 'characters' ? 'character' : 'building'
    const title = catalog === 'characters' ? 'Characters' : 'Buildings'
    useEffect(() => { if (initialSelected) setSelected(initialSelected) }, [initialSelected])
    useEffect(() => { fetch(`/${catalog}/catalog.json`).then(response => response.json()).then(data => setEntries(data[catalog])).catch(() => { setError(`${title} catalog could not be loaded.`); setProgress(null) }) }, [catalog, title])
    useEffect(() => { if (searchOpen) searchInput.current?.focus() }, [searchOpen])
    const entry = entries.find(item => item.id === selected)
    const model = entry ? selectedModel(entry, selectedLevel?.id === entry.id ? selectedLevel.level : 1) : undefined
    const query = search.trim().toLowerCase()
    const visibleEntries = query ? entries.filter(item => `${item.name} ${item.features.join(' ')}`.toLowerCase().includes(query)) : entries
    useEffect(() => {
        if (!model || !canvas.current) return
        let disposed = false
        let cleanup = () => {}
        setError('')
        setAreas(null)
        setMoved(false)
        const startedAt = Date.now()
        setProgress({ phase: 'model', loaded: 0, total: model.triangles, startedAt })
        const url = `/${catalog}/${model.mesh}`
        const ready = (reset: () => void, dispose: () => void) => { resetView.current = reset; cleanup = dispose }
        const loading = model.mesh.toLowerCase().endsWith('.glb')
            ? drawGlb(canvas.current, url, () => disposed, setMoved, setAreas, ready)
            : fetch(url).then(response => { if (!response.ok) throw new Error('Model unavailable'); return response.json() }).then((data: Building) => {
                if (!disposed) setAreas(materialAreas(data.parts))
                if (!disposed && canvas.current) return draw(canvas.current, data, catalog, () => disposed, setMoved, (loaded, phase) => {
                    if (!disposed) setProgress({ phase, loaded, total: model.triangles, startedAt })
                }, ready)
            })
        loading.then(() => { if (!disposed) setProgress(null) }).catch(() => { if (!disposed) { setError(`${title} preview could not be rendered.`); setProgress(null) } })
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
                <button key={item.id} type='button' onClick={() => { setSelected(item.id); if (catalog === 'buildings' && item.id !== selected) router.push(buildingPath(item.name), { scroll: false }) }} aria-pressed={selected === item.id} className={`rounded-lg border px-3 py-3 text-left ${selected === item.id ? 'border-ui-primary bg-ui-primary/10' : 'border-ui-border hover:bg-ui-canvas'}`}>
                    <span className='block font-medium'>{item.name}</span><span className='text-xs text-slate-500 dark:text-slate-400'>{item.triangles.toLocaleString()} triangles</span>
                </button>)}</div>
            {query && visibleEntries.length === 0 && <p className='py-3 text-sm text-ui-secondary'>No {title.toLowerCase()} found.</p>}
        </div>
        <div>
            <div className='relative overflow-hidden rounded-lg border border-ui-border bg-slate-900'>
                <canvas ref={canvas} width={960} height={620} aria-label={`${entry?.name || title} model preview; drag to rotate, scroll to zoom`} className='block aspect-[48/31] w-full cursor-grab touch-none active:cursor-grabbing' />
                {progress && <PreviewLoading progress={progress} />}
                {catalog === 'buildings' && <button type='button' onClick={() => setShowMaterials(value => !value)} aria-label={showMaterials ? 'Hide surface materials' : 'Show surface materials'} aria-expanded={showMaterials} aria-controls='surface-materials' title='Surface materials' className='absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-md border border-white/30 bg-slate-900/85 text-white hover:bg-slate-800'><PieChart aria-hidden='true' className='h-4 w-4' /></button>}
                {moved && <button type='button' onClick={() => resetView.current?.()} aria-label={`Reset ${singular} view`} title='Reset view' className={`absolute ${catalog === 'buildings' ? 'right-14' : 'right-3'} top-3 grid h-9 w-9 place-items-center rounded-md border border-white/30 bg-slate-900/85 text-white hover:bg-slate-800`}><RotateCcw aria-hidden='true' className='h-4 w-4' /></button>}
            </div>
            {error && <p role='alert' className='mt-2 text-sm text-red-400'>{error}</p>}
            {entry && <><div className='mt-3 flex flex-wrap items-center gap-3 text-sm'>
                <strong>{entry.name}</strong><span className='text-ui-secondary'>Drag to rotate · Scroll to zoom</span>
                <Link href={`/${catalog}/${model?.mesh}`} prefetch={false} aria-label={`Open ${entry.name} model file`} className='rounded-md border border-ui-border px-2.5 py-1 font-medium hover:bg-ui-canvas'>{model?.mesh.toLowerCase().endsWith('.glb') ? 'GLB' : 'JSON'}</Link>
                <Link href={`/${catalog}/catalog.json`} prefetch={false} aria-label={`Read ${title.toLowerCase()} catalog JSON`} className='rounded-md border border-ui-border px-2.5 py-1 font-medium hover:bg-ui-canvas'>Catalog</Link>
            </div>
            {catalog === 'buildings' && <dl className='mt-4 grid grid-cols-3 gap-2 rounded-lg border border-ui-border bg-ui-canvas p-3 text-sm'>
                <div><dt className='text-ui-secondary'>Level</dt><dd className='mt-1 font-semibold'>{model && 'level' in model ? model.level : 'Unavailable'}</dd></div>
                <div><dt className='text-ui-secondary'>Hitpoints</dt><dd className='mt-1 font-semibold'>Unavailable</dd></div>
                <div><dt className='text-ui-secondary'>Resource production</dt><dd className='mt-1 font-semibold'>{['main-castle', 'clan-castle', 'barracks', 'boat'].includes(entry.id) ? 'Not applicable' : 'Unavailable'}</dd></div>
            </dl>}
            {entry.variants && entry.variants.length > 0 && <LevelSelector variants={entry.variants} level={'level' in model! ? model.level : 1} onSelect={level => setSelectedLevel({ id: entry.id, level })} />}
            <section aria-label={`${entry.name} features`} className='mt-4'>
                <h3 className='mb-2 font-semibold'>Features</h3>
                <ul className='grid gap-2 text-sm sm:grid-cols-2'>{entry.features.map(feature => <li key={feature} className='flex items-start gap-2 rounded-md bg-ui-canvas px-3 py-2'>
                    <span aria-hidden='true' className='mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-ui-primary' />{feature}
                </li>)}</ul>
            </section>
            {catalog === 'buildings' && showMaterials && <div id='surface-materials'>{areas ? <MaterialAreaChart areas={areas} /> : <p className='mt-4 text-sm text-ui-secondary'>Surface materials are unavailable while the model loads.</p>}</div>}
            {entry.joint_count && <p className='mt-1 text-sm text-ui-secondary'>{entry.joint_count} animation joints · {entry.materials.join(' · ')}</p>}</>}
        </div>
    </section>
}
