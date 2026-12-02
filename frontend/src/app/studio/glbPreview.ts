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

export async function drawGlb(canvas: HTMLCanvasElement, url: string, cancelled: () => boolean, onMoved: (moved: boolean) => void, onAreas: (areas: Record<string, number>) => void, onReady: (reset: () => void, dispose: () => void) => void, cachedData?: ArrayBuffer) {
    const loader = new GLTFLoader()
    const gltf = cachedData ? await loader.parseAsync(cachedData.slice(0), url.slice(0, url.lastIndexOf('/') + 1)) : await loader.loadAsync(url)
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
    const center = bounds.getCenter(new THREE.Vector3())
    const direction = new THREE.Vector3(Math.sin(0.55), 0.65, -Math.cos(0.55)).normalize()
    const camera = new THREE.PerspectiveCamera(39, canvas.width / canvas.height, 0.01, 10000)
    const distance = fitDistance(bounds, direction, camera.fov, camera.aspect) * 1.2
    camera.near = Math.max(distance / 1000, 0.001)
    camera.far = Math.max(distance * 20, 200)
    camera.updateProjectionMatrix()
    camera.position.copy(center).addScaledVector(direction, distance)
    camera.lookAt(center)
    const initial = camera.position.clone()
    const controls = new OrbitControls(camera, canvas)
    controls.target.copy(center)
    controls.enablePan = false
    controls.minDistance = 0.001
    controls.maxDistance = distance * 2.5
    controls.maxPolarAngle = Math.PI - 0.08
    controls.update()
    controls.saveState()
    const render = () => {
        if (cancelled()) return
        const offset = camera.position.clone().sub(center)
        const minimum = fitDistance(bounds, offset, camera.fov, camera.aspect) * 1.02
        if (offset.length() < minimum) camera.position.copy(center).addScaledVector(offset.normalize(), minimum)
        renderer.render(scene, camera)
        onMoved(camera.position.distanceToSquared(initial) > 0.0001)
    }
    controls.addEventListener('change', render)
    onReady(() => controls.reset(), () => { controls.removeEventListener('change', render); controls.dispose(); disposeModel(root); renderer.dispose() })
    render()
}
