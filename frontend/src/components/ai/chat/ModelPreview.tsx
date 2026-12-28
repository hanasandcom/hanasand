import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

type MeshData = { attributes: { position: { array: number[] } }, index: { array: number[] }, color?: number[] }
type Converted = { meshes: MeshData[] } | { glb: ArrayBuffer }

async function load(file: File, worker: Worker) {
    const manager = new T.LoadingManager()
    manager.setURLModifier(url => {
        if (/^(blob:|data:)/.test(url)) return url
        throw Error('External resources disabled')
    })
    if (/\.(json|three)$/i.test(file.name)) {
        const json = JSON.parse(await file.text())
        if (json.object) {
            // Import static geometry only. Never run supplied scripts or shaders.
            json.images = json.textures = json.materials = []
            return new T.ObjectLoader(manager).parse(json)
        }
        return new T.Mesh(new T.BufferGeometryLoader().parse(json))
    }
    const data = await new Promise<Converted>((resolve, reject) => {
        worker.onmessage = event => event.data ? resolve(event.data) : reject()
        worker.onerror = reject
        worker.postMessage(file)
    })
    if ('glb' in data) return (await new GLTFLoader(manager).parseAsync(data.glb, '')).scene
    const group = new T.Group()
    for (const mesh of data.meshes) {
        const geo = new T.BufferGeometry()
        geo.setAttribute('position', new T.Float32BufferAttribute(mesh.attributes.position.array, 3))
        geo.setIndex(Array.from(mesh.index.array))
        geo.computeVertexNormals()
        group.add(new T.Mesh(geo, new T.MeshStandardMaterial({ color: new T.Color().fromArray(mesh.color ?? [.45,.65,.8]), side: T.DoubleSide })))
    }
    return group
}

export default function ModelPreview({ file }: { file: File }) {
    const host = useRef<HTMLDivElement>(null)
    const [status, set] = useState('Loading model…')
    useEffect(() => {
        const el = host.current!
        const worker = new Worker('/chat-model-worker.js')
        let disposed = false
        const timer = setTimeout(() => { worker.terminate(); set('Model conversion timed out') }, 30000)
        const scene = new T.Scene()
        let renderer: T.WebGLRenderer | undefined
        let controls: OrbitControls | undefined
        let observer: ResizeObserver | undefined
        load(file, worker).then(object => {
            if (disposed) return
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
            el.appendChild(view.domElement)
            controls = new OrbitControls(camera, view.domElement)
            controls.target.copy(bounds.center)
            controls.update()
            const draw = () => view.render(scene, camera)
            controls.addEventListener('change', draw)
            observer = new ResizeObserver(() => {
                camera.aspect = el.clientWidth / Math.max(1, el.clientHeight)
                camera.zoom = Math.min(1, camera.aspect)
                camera.updateProjectionMatrix()
                view.setSize(el.clientWidth, el.clientHeight)
                draw()
            })
            observer.observe(el)
            set('')
        }).catch(() => { if (!disposed) set('Unable to render this model or file version.') })
            .finally(() => { clearTimeout(timer); worker.terminate() })
        return () => {
            disposed = true
            clearTimeout(timer)
            worker.terminate()
            observer?.disconnect()
            controls?.dispose()
            scene.traverse(node => {
                if (!(node instanceof T.Mesh)) return
                node.geometry.dispose()
                for (const mat of [node.material].flat()) {
                    for (const value of Object.values(mat)) if (value instanceof T.Texture) value.dispose()
                    mat.dispose()
                }
            })
            renderer?.domElement.remove()
            renderer?.dispose()
        }
    }, [file])
    return <><div ref={host} className={status ? 'h-0' : 'h-[55vh]'} aria-label='3D model'/>
        {status || <span className='text-xs text-ui-muted'>Drag to rotate · Scroll to zoom</span>}</>
}
