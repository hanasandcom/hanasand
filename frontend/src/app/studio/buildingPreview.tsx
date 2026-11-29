'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import * as THREE from 'three'

type Entry = { id: string, name: string, mesh: string, triangles: number, materials: string[], features: string[], material_area_m2: Record<string, number>, bounds: { min: number[], max: number[] } }
type Part = { material: string, texture: string | null, vertices: number[][], indices: number[] }
type Building = { parts: Part[], bounds: { min: number[], max: number[] } }

async function draw(canvas: HTMLCanvasElement, building: Building, yaw: number, cancelled: () => boolean) {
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
    const radius = Math.max(size.x, size.y, size.z) * 2.6
    const camera = new THREE.PerspectiveCamera(39, canvas.width / canvas.height, 0.1, 200)
    camera.position.set(center.x + Math.sin(yaw) * radius, center.y + radius * 0.57, center.z + Math.cos(yaw) * radius)
    camera.lookAt(center)
    const loader = new THREE.TextureLoader()
    const textures = new Map<string, THREE.Texture>()
    try {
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
                texture = await loader.loadAsync(`/buildings/textures/${part.texture}`)
                texture.wrapS = texture.wrapT = THREE.RepeatWrapping
                texture.colorSpace = THREE.SRGBColorSpace
                textures.set(part.texture, texture)
            }
            const material = new THREE.MeshStandardMaterial({
                map: texture ?? null, vertexColors: true, side: THREE.DoubleSide,
                roughness: 0.9, metalness: 0,
                alphaTest: part.material === 'foliage' ? 0.28 : 0,
                transparent: part.material === 'fire',
            })
            scene.add(new THREE.Mesh(geometry, material))
        }
        if (!cancelled()) renderer.render(scene, camera)
    } finally {
        scene.traverse(object => {
            if (object instanceof THREE.Mesh) {
                object.geometry.dispose()
                if (object.material instanceof THREE.Material) object.material.dispose()
            }
        })
        textures.forEach(texture => texture.dispose())
        renderer.dispose()
    }
}

export default function BuildingPreview() {
    const [entries, setEntries] = useState<Entry[]>([])
    const [selected, setSelected] = useState('keep')
    const [yaw, setYaw] = useState(-0.55)
    const [error, setError] = useState('')
    const canvas = useRef<HTMLCanvasElement>(null)
    useEffect(() => { fetch('/buildings/catalog.json').then(response => response.json()).then(data => setEntries(data.buildings)).catch(() => setError('Building catalog could not be loaded.')) }, [])
    const entry = entries.find(item => item.id === selected)
    useEffect(() => {
        if (!entry || !canvas.current) return
        let disposed = false
        setError('')
        fetch(`/buildings/${entry.mesh}`).then(response => response.json()).then((data: Building) => {
            if (!disposed && canvas.current) return draw(canvas.current, data, yaw, () => disposed)
        }).catch(() => { if (!disposed) setError('Building preview could not be rendered.') })
        return () => { disposed = true }
    }, [entry, yaw])
    return <section aria-label='Building models' className='grid gap-5 rounded-xl border border-ui-border bg-ui-panel p-4 md:grid-cols-[minmax(12rem,1fr)_minmax(0,2fr)]'>
        <div><h2 className='mb-3 text-xl font-semibold'>Buildings</h2><div className='grid gap-2'>{entries.map(item =>
            <button key={item.id} type='button' onClick={() => { setSelected(item.id); setYaw(-0.55) }} aria-pressed={selected === item.id} className={`rounded-lg border px-3 py-3 text-left ${selected === item.id ? 'border-ui-primary bg-ui-primary/10' : 'border-ui-border hover:bg-ui-canvas'}`}>
                <span className='block font-medium'>{item.name}</span><span className='text-sm text-ui-secondary'>{item.triangles.toLocaleString()} triangles</span>
            </button>)}</div></div>
        <div><div className='overflow-hidden rounded-lg border border-ui-border bg-slate-900'><canvas ref={canvas} width={960} height={620} aria-label={`${entry?.name || 'Building'} model preview`} className='block aspect-[48/31] w-full' /></div>
            {error && <p role='alert' className='mt-2 text-sm text-red-400'>{error}</p>}
            {entry && <><div className='mt-3 flex flex-wrap items-center gap-3 text-sm'><strong>{entry.name}</strong><button type='button' onClick={() => setYaw(value => value - Math.PI / 2)} className='rounded border border-ui-border px-3 py-1'>Turn left</button><button type='button' onClick={() => setYaw(value => value + Math.PI / 2)} className='rounded border border-ui-border px-3 py-1'>Turn right</button><Link href={`/buildings/${entry.mesh}`} prefetch={false} className='underline'>Read model JSON</Link><Link href='/buildings/catalog.json' prefetch={false} className='underline'>Read catalog JSON</Link></div>
                <p className='mt-3 text-sm text-ui-secondary'>{entry.features.join(' · ')}</p>
                <p className='mt-1 text-sm text-ui-secondary'>Surface area by material: {Object.entries(entry.material_area_m2).map(([name, area]) => `${name} ${Math.round(area)} m²`).join(' · ')}</p></>}
        </div>
    </section>
}
