import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

export function sceneMaterialAreas(root: THREE.Object3D): Record<string, number> {
    const areas: Record<string, number> = {}
    root.updateMatrixWorld(true)
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
    root.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return
        const geometry = object.geometry, positions = geometry.getAttribute('position')
        if (!positions) return
        const index = geometry.getIndex(), count = index?.count ?? positions.count
        const materials = Array.isArray(object.material) ? object.material : [object.material]
        const groups = Array.isArray(object.material) ? geometry.groups : [{ start: 0, count, materialIndex: 0 }]
        for (const group of groups) {
            const material = materials[group.materialIndex ?? 0]
            if (!material) continue
            const name = material.name || 'Material'
            let area = 0
            for (let i = group.start; i + 2 < Math.min(count, group.start + group.count); i += 3) {
                const at = (n: number) => index ? index.getX(n) : n
                a.fromBufferAttribute(positions, at(i)).applyMatrix4(object.matrixWorld)
                b.fromBufferAttribute(positions, at(i + 1)).applyMatrix4(object.matrixWorld)
                c.fromBufferAttribute(positions, at(i + 2)).applyMatrix4(object.matrixWorld)
                area += b.sub(a).cross(c.sub(a)).length() / 2
            }
            areas[name] = (areas[name] ?? 0) + area
        }
    })
    return areas
}

function disposeModel(root: THREE.Object3D) {
    const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>(), textures = new Set<THREE.Texture>()
    root.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return
        geometries.add(object.geometry)
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
            materials.add(material)
            for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value)
        }
    })
    geometries.forEach(geometry => geometry.dispose())
    materials.forEach(material => material.dispose())
    textures.forEach(texture => texture.dispose())
}

export async function drawGlb(canvas: HTMLCanvasElement, url: string, cancelled: () => boolean, onMoved: (moved: boolean) => void, onAreas: (areas: Record<string, number>) => void, onReady: (reset: () => void, dispose: () => void) => void) {
    const gltf = await new GLTFLoader().loadAsync(url)
    const root = gltf.scene
    if (cancelled()) { disposeModel(root); return }
    const bounds = new THREE.Box3().setFromObject(root)
    if (bounds.isEmpty()) { disposeModel(root); throw new Error('Model has no geometry') }
    onAreas(sceneMaterialAreas(root))
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
    renderer.setSize(canvas.width, canvas.height, false)
    renderer.setClearColor(0x202b39)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    const scene = new THREE.Scene()
    scene.add(root, new THREE.AmbientLight(0xffffff, 2.1))
    const sun = new THREE.DirectionalLight(0xffffff, 2.7)
    sun.position.set(-5, 10, 7)
    scene.add(sun)
    const center = bounds.getCenter(new THREE.Vector3()), size = bounds.getSize(new THREE.Vector3())
    const radius = Math.max(size.x, size.y, size.z) * (size.y < 1.5 ? 1.45 : 2)
    const camera = new THREE.PerspectiveCamera(39, canvas.width / canvas.height, Math.max(radius / 1000, 0.001), Math.max(radius * 20, 200))
    camera.position.set(center.x + Math.sin(0.55) * radius, center.y + radius * 0.65, center.z - Math.cos(0.55) * radius)
    camera.lookAt(center)
    const initial = camera.position.clone()
    const controls = new OrbitControls(camera, canvas)
    controls.target.copy(center)
    controls.enablePan = false
    controls.minDistance = radius * 0.55
    controls.maxDistance = radius * 2.5
    controls.maxPolarAngle = Math.PI - 0.08
    controls.update()
    controls.saveState()
    const render = () => { if (!cancelled()) { renderer.render(scene, camera); onMoved(camera.position.distanceToSquared(initial) > 0.0001) } }
    controls.addEventListener('change', render)
    onReady(() => controls.reset(), () => { controls.removeEventListener('change', render); controls.dispose(); disposeModel(root); renderer.dispose() })
    render()
}
