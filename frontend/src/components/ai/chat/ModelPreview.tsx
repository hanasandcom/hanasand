import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { BlendScene } from '@arcue/blend'
import { blendSceneToObject } from './blendModelScene'
import { parseModelGlb } from './modelPreviewResources'
type MeshData = { attributes: { position: { array: number[] } }, index: { array: number[] }, color?: number[] }
export type ModelPreviewConversion = { meshes: MeshData[] } | { glb: ArrayBuffer } | { blend: BlendScene } | { error: string }

async function load(file: File, worker: Worker, companionFiles: File[]) {
    if (/\.(json|three)$/i.test(file.name)) {
        const json = JSON.parse(await file.text())
        if (json.object) {
            // Import static geometry only. Never run supplied scripts or shaders.
            json.images = json.textures = json.materials = []
            return new T.ObjectLoader().parse(json)
        }
        return new T.Mesh(new T.BufferGeometryLoader().parse(json))
    }
    const data = await new Promise<ModelPreviewConversion>((resolve, reject) => {
        worker.onmessage = event => event.data && !('error' in event.data)
            ? resolve(event.data) : reject(Error(event.data?.error || 'Model import failed.'))
        worker.onerror = reject
        worker.postMessage({ file, companionFiles })
    })
    return parseConvertedModel(data, companionFiles)
}

export async function parseConvertedModel(data: ModelPreviewConversion, companionFiles: File[] = []) {
    if ('error' in data) throw Error(data.error)
    if ('blend' in data) {
        const object = await blendSceneToObject(data.blend)
        object.userData.previewWarnings = data.blend.warnings.map(warning => warning.message)
        const externalTexture = data.blend.materials.some(material => material.baseColorTexture &&
            !data.blend.images[material.baseColorTexture.image]?.packed)
        if (externalTexture) {
            object.userData.previewWarnings.push('One or more external Blender textures are not packed and were not loaded.')
        }
        return object
    }
    if ('glb' in data) return parseModelGlb(data.glb, companionFiles)
    const group = new T.Group()
    for (const mesh of data.meshes) {
        const geo = new T.BufferGeometry()
        geo.setAttribute('position', new T.Float32BufferAttribute(mesh.attributes.position.array, 3))
        geo.setIndex(Array.from(mesh.index.array))
        geo.computeVertexNormals()
        const color = new T.Color().fromArray(mesh.color ?? [.45,.65,.8])
        if (Math.max(color.r, color.g, color.b) < .04) color.addScalar(.12)
        group.add(new T.Mesh(geo, new T.MeshStandardMaterial({ color, side: T.DoubleSide })))
    }
    return group
}
type Props = { onFrame?: (result: string) => void, file: File, companionFiles?: File[], compact?: boolean, fullscreen?: boolean }

const emptyCompanions: File[] = []
export default function ModelPreview({ file, companionFiles = emptyCompanions, onFrame, compact = false, fullscreen = false }: Props) {
    const host = useRef<HTMLDivElement>(null)
    const sceneRef = useRef<T.Object3D | null>(null)
    const renderRef = useRef<(() => void) | null>(null)
    const [warning, setWarning] = useState('')
    const [status, set] = useState('Loading model…')
    const [ready, setReady] = useState(false)
    const [look, setLook] = useState<'original' | 'clay' | 'wireframe'>('original')
    const toolbarClass = [
        'absolute left-2 top-2 flex items-center gap-2 rounded-full border border-ui-border',
        'bg-ui-canvas/90 px-2 py-1 text-xs shadow',
    ].join(' ')
    const helpClass = [
        'absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-ui-canvas/90',
        'px-3 py-1 text-xs text-ui-muted',
    ].join(' ')
    useEffect(() => {
        setReady(false)
        const el = host.current!
        const worker = /\.blend$/i.test(file.name)
            ? new Worker(new URL('./blendModelWorker.ts', import.meta.url), { type: 'module' })
            : new Worker('/chat-model-worker.js')
        let disposed = false
        const timer = setTimeout(() => {
            worker.terminate()
            const message = 'Model conversion timed out after 30 seconds.'
            set(message)
            onFrame?.('The viewer could not render the uploaded model: ' + message)
        }, 30000)
        const scene = new T.Scene()
        let renderer: T.WebGLRenderer | undefined
        let controls: OrbitControls | undefined
        let observer: ResizeObserver | undefined
        load(file, worker, companionFiles).then(object => {
            if (disposed) return
            sceneRef.current = object
            scene.add(object)
            const bounds = new T.Box3().setFromObject(object).getBoundingSphere(new T.Sphere())
            const r = bounds.radius
            if (!Number.isFinite(r) || r <= 0) throw Error()
            const camera = new T.PerspectiveCamera(45, 1, r / 1000, r * 100)
            camera.position.copy(bounds.center).add(new T.Vector3(2, 1.4, 2).multiplyScalar(r))
            scene.add(new T.HemisphereLight(0xffffff, 0x8899aa, 2))
            const sun = new T.DirectionalLight(0xffffff, 2)
            sun.position.set(3, 5, 4)
            scene.add(sun)
            const view = renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
            view.setPixelRatio(Math.min(window.devicePixelRatio || 1, compact ? 1.25 : 2))
            el.appendChild(view.domElement)
            controls = new OrbitControls(camera, view.domElement)
            controls.enabled = !compact
            controls.target.copy(bounds.center)
            controls.update()
            const draw = () => view.render(scene, camera)
            renderRef.current = draw
            controls.addEventListener('change', draw)
            observer = new ResizeObserver(() => {
                camera.aspect = el.clientWidth / Math.max(1, el.clientHeight)
                camera.zoom = Math.min(1, camera.aspect)
                camera.updateProjectionMatrix()
                view.setSize(el.clientWidth, el.clientHeight)
                draw()
            })
            observer.observe(el)
            draw()
            const warnings = object.userData.previewWarnings as string[] | undefined
            const note = warnings?.length ? ' Preview notes: ' + [...new Set(warnings)].join(' ') : ''
            setWarning(note)
            onFrame?.('Rendered in the interactive viewer. Triangles drawn: ' + view.info.render.triangles + '.' + note)
            setReady(true)
            set('')
        }).catch(error => { if (!disposed) {
            const message = error instanceof Error ? error.message : 'Model import failed.'
            set(message)
            onFrame?.('The viewer could not render the uploaded model: ' + message)
        } })
            .finally(() => { clearTimeout(timer); worker.terminate() })
        return () => {
            disposed = true
            clearTimeout(timer)
            sceneRef.current = null
            renderRef.current = null
            worker.terminate()
            observer?.disconnect()
            controls?.dispose()
            scene.traverse(node => {
                if (!(node instanceof T.Mesh)) return
                node.geometry.dispose()
                const current = Array.isArray(node.material) ? node.material : [node.material]
                const original = Array.isArray(node.userData.baseMaterials) ? node.userData.baseMaterials as T.Material[] : []
                for (const mat of new Set([...current, ...original])) {
                    for (const value of Object.values(mat)) if (value instanceof T.Texture) value.dispose()
                    mat.dispose()
                }
            })
            renderer?.domElement.remove()
            renderer?.dispose()
        }
    }, [compact, file, onFrame, companionFiles])
    useEffect(() => {
        const root = ready ? sceneRef.current : null
        if (!root) return
        root.traverse(node => {
            if (!(node instanceof T.Mesh)) return
            const materials = Array.isArray(node.material) ? node.material : [node.material]
            if (!node.userData.baseMaterials) node.userData.baseMaterials = materials
            const base = node.userData.baseMaterials as T.Material[]
            const next = base.map(material => {
                const copy = material.clone()
                if (look === 'clay') {
                    const item = copy as T.Material & { color?: T.Color, metalness?: number, roughness?: number }
                    item.color?.set('#b8c2d0')
                    if ('metalness' in item) item.metalness = 0
                    if ('roughness' in item) item.roughness = .92
                }
                if (look === 'wireframe' && 'wireframe' in copy) (copy as T.Material & { wireframe: boolean }).wireframe = true
                return copy
            })
            const current = Array.isArray(node.material) ? node.material : [node.material]
            current.forEach(material => { if (!base.includes(material)) material.dispose() })
            const multiple = Array.isArray(node.userData.baseMaterials) && node.userData.baseMaterials.length > 1
            node.material = multiple ? next : next[0]
        })
        renderRef.current?.()
    }, [look, ready])
    return <div className='relative h-full w-full'>
        <div ref={host} aria-label='3D model'
            className={status ? 'h-0' : compact ? 'h-full min-h-0 w-full' : fullscreen
                ? 'h-[calc(100dvh-5rem)] w-full' : 'h-[min(72vh,680px)] min-h-64 w-full'}/>
        {!compact && !status && <div className={toolbarClass}>
            <label className='sr-only' htmlFor='model-look'>Material appearance</label>
            <select id='model-look' aria-label='Material appearance' value={look}
                onChange={event => setLook(event.target.value as typeof look)}
                className='bg-transparent text-xs outline-none'>
                <option value='original'>Original materials</option>
                <option value='clay'>Clay study</option>
                <option value='wireframe'>Wireframe</option>
            </select>
        </div>}
        {!compact && !status && !warning && <span className={helpClass}>Drag to rotate · Scroll to zoom</span>}
        {!compact && !status && warning && <div role='status' className='absolute inset-x-2 bottom-2 rounded-lg bg-ui-panel/90 p-2 text-xs'>{warning}</div>}
        {status && <div className='absolute inset-0 grid place-items-center text-xs text-ui-muted'>{status}</div>}
    </div>
}
