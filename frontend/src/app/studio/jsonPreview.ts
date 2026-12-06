import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { PreviewProgress } from './previewLoading'

type Part = { material: string, texture: string | null, base_color?: number[], metallic?: number, roughness?: number, double_sided?: boolean, vertices: number[][], indices: number[] }
export type Building = { parts: Part[], bounds: { min: number[], max: number[] } }
type Catalog = 'buildings' | 'characters' | 'structures'
const DEFAULT_YAW = 0.55

export async function draw(canvas: HTMLCanvasElement, building: Building, catalog: Catalog, cancelled: () => boolean, onMoved: (moved: boolean) => void, onProgress: (loaded: number, phase: PreviewProgress['phase']) => void, onReady: (reset: () => void, dispose: () => void) => void) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: catalog === 'buildings' })
    renderer.setSize(canvas.width, canvas.height, false)
    renderer.setClearColor(catalog === 'buildings' ? 0x000000 : 0x202b39, catalog === 'buildings' ? 0 : 1)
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
    controls.enablePan = catalog === 'buildings'
    controls.minDistance = radius * (catalog === 'buildings' ? 0.06 : 0.55)
    controls.maxDistance = radius * (catalog === 'buildings' ? 1.9 : 2.5)
    controls.maxPolarAngle = Math.PI - 0.08
    controls.update()
    controls.saveState()
    const render = () => {
        if (cancelled()) return
        renderer.render(scene, camera)
        onMoved(camera.position.distanceToSquared(defaultPosition) > 0.0001 || controls.target.distanceToSquared(center) > 0.0001)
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

