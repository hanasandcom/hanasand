import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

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

// Distance required to keep every corner of the world-space bounds in view.
export function fitDistance(bounds: THREE.Box3, direction: THREE.Vector3, fov: number, aspect: number) {
    const center = bounds.getCenter(new THREE.Vector3())
    const back = direction.clone().normalize()
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), back).normalize()
    if (right.lengthSq() < 0.0001) right.set(1, 0, 0)
    const up = new THREE.Vector3().crossVectors(back, right).normalize()
    const vertical = Math.tan(THREE.MathUtils.degToRad(fov / 2))
    let distance = 0
    for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) for (const z of [bounds.min.z, bounds.max.z]) {
        const corner = new THREE.Vector3(x, y, z).sub(center)
        distance = Math.max(distance, corner.dot(back) + Math.max(Math.abs(corner.dot(up)) / vertical, Math.abs(corner.dot(right)) / (vertical * aspect)))
    }
    return Math.max(distance, 0.01)
}

export async function drawGlb(canvas: HTMLCanvasElement, url: string, cancelled: () => boolean, onMoved: (moved: boolean) => void, onAreas: (areas: Record<string, number>) => void, onReady: (reset: () => void, dispose: () => void) => void, cachedData?: ArrayBuffer, transparentBackground = false) {
    const loader = new GLTFLoader()
    loader.setMeshoptDecoder(MeshoptDecoder)
    const gltf = cachedData ? await loader.parseAsync(cachedData.slice(0), url.slice(0, url.lastIndexOf('/') + 1)) : await loader.loadAsync(url)
    const root = gltf.scene
    if (cancelled()) { disposeModel(root); return }
    const isStructure = url.includes('/enemy-structures/')
    // These Blender sources are authored Y-up; the legacy export applied the
    // Z-up conversion a second time. Correct the root for all structure GLBs.
    if (isStructure) { root.rotation.x = Math.PI / 2; root.updateMatrixWorld(true) }
    const bounds = new THREE.Box3().setFromObject(root)
    if (bounds.isEmpty()) { disposeModel(root); throw new Error('Model has no geometry') }
    // Character cards never show the material-area chart. Walking every face
    // to calculate areas here can block the main thread for tens of seconds on
    // detailed enemy meshes (over a million triangles).
    if (!url.includes('/characters/')) {
        const calculateAreas = () => onAreas(sceneMaterialAreas(root))
        const requestIdle = (window as Window & { requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number }).requestIdleCallback
        if (requestIdle) requestIdle(calculateAreas, { timeout: 5000 })
        else window.setTimeout(calculateAreas, 1000)
    }
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: transparentBackground })
    renderer.setSize(canvas.width, canvas.height, false)
    renderer.setClearColor(transparentBackground ? 0x000000 : 0x202b39, transparentBackground ? 0 : 1)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.4
    const scene = new THREE.Scene()
    scene.add(root, new THREE.AmbientLight(0xffffff, 3.2))
    const skyFill = new THREE.HemisphereLight(0xf0f4ff, 0x73695d, 2.4)
    scene.add(skyFill)
    const sun = new THREE.DirectionalLight(0xfff5e6, 4.8)
    sun.position.set(-5, 10, 7)
    const frontFill = new THREE.DirectionalLight(0xffffff, 3.0)
    frontFill.position.set(6, 4, 8)
    const rimFill = new THREE.DirectionalLight(0xb9d5ff, 1.8)
    rimFill.position.set(2, 6, -8)
    scene.add(sun, frontFill, rimFill)
    const center = bounds.getCenter(new THREE.Vector3())
    const isCharacter = url.includes('/characters/')
    const direction = isStructure
        ? new THREE.Vector3(Math.sin(0.45), 0.48, Math.cos(0.45)).normalize()
        : isCharacter
            ? new THREE.Vector3(Math.sin(0.35), 0.28, Math.cos(0.35)).normalize()
            : new THREE.Vector3(Math.sin(0.55), 0.65, -Math.cos(0.55)).normalize()
    const camera = new THREE.PerspectiveCamera(39, canvas.width / canvas.height, 0.01, 10000)
    const distance = fitDistance(bounds, direction, camera.fov, camera.aspect) * (isCharacter ? 1.0 : isStructure ? 1.05 : 1.2)
    camera.near = Math.max(distance / 1000, 0.001)
    camera.far = Math.max(distance * 20, 200)
    camera.updateProjectionMatrix()
    camera.position.copy(center).addScaledVector(direction, distance)
    camera.lookAt(center)
    const initial = camera.position.clone()
    const controls = new OrbitControls(camera, canvas)
    controls.target.copy(center)
    controls.enablePan = true
    controls.minDistance = Math.max(distance * 0.06, camera.near * 2)
    controls.maxDistance = distance * 1.5
    controls.maxPolarAngle = Math.PI - 0.08
    controls.update()
    controls.saveState()
    const render = () => {
        if (cancelled()) return
        renderer.render(scene, camera)
        onMoved(camera.position.distanceToSquared(initial) > 0.0001 || controls.target.distanceToSquared(center) > 0.0001)
    }
    controls.addEventListener('change', render)
    onReady(() => controls.reset(), () => { controls.removeEventListener('change', render); controls.dispose(); disposeModel(root); renderer.dispose() })
    render()
}
