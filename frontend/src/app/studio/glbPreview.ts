import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { disposeModel, sceneMaterialAreas } from './glbPreviewScene'

// Distance required to keep every corner of the world-space bounds in view.
export function fitDistance(
    bounds: THREE.Box3,
    direction: THREE.Vector3,
    fov: number,
    aspect: number,
) {
    const center = bounds.getCenter(new THREE.Vector3())
    const back = direction.clone().normalize()
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), back).normalize()
    if (right.lengthSq() < 0.0001) right.set(1, 0, 0)
    const up = new THREE.Vector3().crossVectors(back, right).normalize()
    const vertical = Math.tan(THREE.MathUtils.degToRad(fov / 2))
    let distance = 0
    for (const x of [bounds.min.x, bounds.max.x])
        for (const y of [bounds.min.y, bounds.max.y])
            for (const z of [bounds.min.z, bounds.max.z]) {
                const corner = new THREE.Vector3(x, y, z).sub(center)
                distance = Math.max(
                    distance,
                    corner.dot(back) +
                        Math.max(
                            Math.abs(corner.dot(up)) / vertical,
                            Math.abs(corner.dot(right)) / (vertical * aspect),
                        ),
                )
            }
    return Math.max(distance, 0.01)
}

export async function drawGlb(
    canvas: HTMLCanvasElement,
    url: string,
    cancelled: () => boolean,
    onMoved: (moved: boolean) => void,
    onAreas: (areas: Record<string, number>) => void,
    onReady: (reset: () => void, dispose: () => void) => void,
    cachedData?: ArrayBuffer,
    transparentBackground = false,
) {
    const loader = new GLTFLoader()
    loader.setMeshoptDecoder(MeshoptDecoder)
    const gltf = cachedData
        ? await loader.parseAsync(cachedData.slice(0), url.slice(0, url.lastIndexOf('/') + 1))
        : await loader.loadAsync(url)
    const root = gltf.scene
    if (cancelled()) {
        disposeModel(root)
        return
    }
    const isStructure = url.includes('/enemy-structures/')
    // These Blender sources are authored Y-up; the legacy export applied the
    // Z-up conversion a second time. Correct the root for all structure GLBs.
    if (isStructure) {
        root.rotation.x = Math.PI / 2
        root.updateMatrixWorld(true)
    }
    const bounds = new THREE.Box3().setFromObject(root)
    if (bounds.isEmpty()) {
        disposeModel(root)
        throw new Error('Model has no geometry')
    }
    // Character cards never show the material-area chart. Walking every face
    // to calculate areas here can block the main thread for tens of seconds on
    // detailed enemy meshes (over a million triangles).
    if (!url.includes('/characters/')) {
        const calculateAreas = () => onAreas(sceneMaterialAreas(root))
        const requestIdle = (
            window as Window & {
                requestIdleCallback?: (
                    callback: () => void,
                    options?: { timeout: number },
                ) => number
            }
        ).requestIdleCallback
        if (requestIdle) requestIdle(calculateAreas, { timeout: 5000 })
        else window.setTimeout(calculateAreas, 1000)
    }
    const renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: transparentBackground,
    })
    renderer.setSize(canvas.width, canvas.height, false)
    renderer.setClearColor(
        transparentBackground ? 0x000000 : 0x202b39,
        transparentBackground ? 0 : 1,
    )
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.4
    const scene = new THREE.Scene()
    scene.add(root, new THREE.AmbientLight(0xffffff, 3.2))
    const skyFill = new THREE.HemisphereLight(0xf0f4ff, 0x8b8173, 3.1)
    scene.add(skyFill)
    const sun = new THREE.DirectionalLight(0xfff5e6, 4.8)
    sun.position.set(-5, 10, 7)
    const frontFill = new THREE.DirectionalLight(0xffffff, 3.0)
    frontFill.position.set(6, 4, 8)
    const rimFill = new THREE.DirectionalLight(0xd9e7ff, 3.4)
    rimFill.position.set(2, 6, -8)
    const rearFill = new THREE.DirectionalLight(0xffe4c2, 2.2)
    rearFill.position.set(-7, 3, -6)
    const cameraFill = new THREE.PointLight(0xe6efff, isStructure ? 42 : 24, 0, 1.7)
    scene.add(sun, frontFill, rimFill, rearFill, cameraFill)
    const center = bounds.getCenter(new THREE.Vector3())
    const isCharacter = url.includes('/characters/')
    const direction = isStructure
        ? new THREE.Vector3(Math.sin(0.45), 0.48, Math.cos(0.45)).normalize()
        : isCharacter
            ? new THREE.Vector3(Math.sin(0.35), 0.28, Math.cos(0.35)).normalize()
            : new THREE.Vector3(Math.sin(0.55), 0.65, -Math.cos(0.55)).normalize()
    const camera = new THREE.PerspectiveCamera(39, canvas.width / canvas.height, 0.01, 10000)
    const distance =
        fitDistance(bounds, direction, camera.fov, camera.aspect) *
        (isCharacter ? 1.0 : isStructure ? 1.05 : 1.2)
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
        // The rear and camera-side fills keep sculpted details readable as the
        // user orbits around structures, while the directional key preserves
        // the intended shape and shadow direction.
        cameraFill.position.copy(camera.position)
        renderer.render(scene, camera)
        onMoved(
            camera.position.distanceToSquared(initial) > 0.0001 ||
                controls.target.distanceToSquared(center) > 0.0001,
        )
    }
    controls.addEventListener('change', render)
    onReady(
        () => controls.reset(),
        () => {
            controls.removeEventListener('change', render)
            controls.dispose()
            disposeModel(root)
            renderer.dispose()
        },
    )
    render()
}
