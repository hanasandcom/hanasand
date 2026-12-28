import { useEffect, useRef } from 'react'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { RotateCcw } from 'lucide-react'
import { renderSoftware } from './renderSoftware'
import type { Solid } from './visualization'

function geometry(item: Solid, detail: number) {
    switch (item.type) {
        case 'box': return detail > 24 ? new RoundedBoxGeometry(1, 1, 1, 3, 0.055) : new T.BoxGeometry()
        case 'sphere': return new T.SphereGeometry(0.5, detail, detail / 2)
        case 'cylinder': return new T.CylinderGeometry(0.5, 0.5, 1, detail)
        case 'cone': return new T.ConeGeometry(0.5, 1, detail)
        case 'mesh': {
            const shape = new T.BufferGeometry()
            shape.setAttribute('position', new T.Float32BufferAttribute(item.vertices.flat(), 3))
            shape.setIndex(item.faces.flat())
            shape.computeVertexNormals()
            return shape
        }
    }
}

function drawShadow(canvas: HTMLCanvasElement, meshes: T.Mesh[], camera: T.Camera, floor: number, size: number,
    scale: number, width: number, height: number) {
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx || camera.position.y <= 0) return
    const box = new T.Box3(), center = new T.Vector3(), span = new T.Vector3()
    for (const mesh of meshes) {
        box.setFromObject(mesh)
        const gap = Math.max(0, (box.min.y - floor) / size)
        if (gap > 0.22) continue
        box.getCenter(center)
        box.getSize(span)
        center.y = floor
        center.project(camera)
        ctx.fillStyle = 'rgba(0,0,0,' + (0.45 * Math.exp(-gap * 10)) + ')'
        ctx.beginPath()
        const radius = Math.max(span.x, span.z) / (2 * scale)
        const squash = Math.max(0.15, camera.position.y / camera.position.length())
        ctx.ellipse((center.x + 1) * width / 2, (1 - center.y) * height / 2, radius, radius * squash, 0, 0, Math.PI * 2)
        ctx.fill()
    }
}

export default function OrbitScene({ objects, title }: { objects: Solid[], title?: string }) {
    const ref = useRef<HTMLDivElement>(null)
    const reset = useRef<() => void>(undefined)
    useEffect(() => {
        const host = ref.current
        if (!host) return
        const canvas = document.createElement('canvas')
        const context = canvas.getContext('webgl2', { antialias: true, alpha: true })
        const renderer = context ? new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true }) : null
        const scene = new T.Scene()
        const key = new T.DirectionalLight(0xfff3de, 2.25)
        key.position.set(4, 7, 3)
        const rim = new T.DirectionalLight(0xd5eaff, 2.1)
        rim.position.set(-3, 4, -4)
        scene.add(new T.HemisphereLight(0xffffff, 0x9da7bc, 1.65), key, rim)
        const group = new T.Group()
        scene.add(group)
        const meshes = objects.map(item => {
            const mesh = new T.Mesh(geometry(item, context ? 48 : 24),
                new T.MeshStandardMaterial({ color: item.color, side: T.DoubleSide, roughness: 0.49, metalness: 0.08 }))
            if (item.type !== 'mesh') {
                mesh.position.set(...item.position)
                mesh.scale.set(...item.size)
                const [x, y, z] = item.rotation ?? [0, 0, 0]
                mesh.rotation.set(T.MathUtils.degToRad(x), T.MathUtils.degToRad(y), T.MathUtils.degToRad(z), 'ZYX')
            }
            group.add(mesh)
            return mesh
        })
        const bounds = new T.Box3().setFromObject(group, true)
        const size = Math.max(bounds.getSize(new T.Vector3()).length(), 1e-8)
        group.position.copy(bounds.getCenter(new T.Vector3())).negate()
        group.updateMatrixWorld()
        const floor = bounds.min.y + group.position.y
        const camera = new T.OrthographicCamera(-1, 1, 1, -1, size / 100, size * 8)
        camera.position.set(4, 3, 7).setLength(size * 3)
        const shadow = document.createElement('canvas')
        shadow.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;filter:blur(7px)'
        canvas.style.cssText = 'position:relative;width:100%;height:100%;display:block'
        host.append(shadow, canvas)
        const controls = new OrbitControls(camera, canvas)
        controls.enablePan = false
        controls.enableZoom = false
        controls.update()
        controls.saveState()
        reset.current = () => controls.reset()
        let frame = 0
        let refine = 0
        const render = (draft = false) => {
            const width = host.clientWidth, height = host.clientHeight
            if (!width || !height) return
            camera.updateMatrixWorld()
            const extent = new T.Box3()
            const matrix = new T.Matrix4()
            const point = new T.Vector3()
            // Estimate covered pixels, so a finely tessellated shape keeps its full resolution.
            let area = 0
            const triangle = new T.Box3()
            for (const mesh of meshes) {
                matrix.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld)
                const positions = mesh.geometry.attributes.position
                const indices = mesh.geometry.index
                if (!renderer && indices) {
                    for (let i = 0; i < indices.count; i += 3) {
                        triangle.makeEmpty()
                        for (let j = i; j < i + 3; j++) {
                            triangle.expandByPoint(point.fromBufferAttribute(positions, indices.getX(j)).applyMatrix4(matrix))
                        }
                        area += (triangle.max.x - triangle.min.x) * (triangle.max.y - triangle.min.y)
                    }
                }
                for (let i = 0; i < positions.count; i++) {
                    extent.expandByPoint(point.fromBufferAttribute(positions, i).applyMatrix4(matrix))
                }
            }
            const center = extent.getCenter(point)
            const span = extent.getSize(new T.Vector3())
            const scale = Math.max(span.x / width, span.y / height, size * 0.00001) * 1.19
            camera.left = center.x - width * scale / 2
            camera.right = center.x + width * scale / 2
            camera.top = center.y + height * scale / 2
            camera.bottom = center.y - height * scale / 2
            camera.updateProjectionMatrix()
            drawShadow(shadow, meshes, camera, floor, size, scale, width, height)
            const budget = draft ? 16000000 : 90000000
            const limit = Math.sqrt(budget / (Math.max(1, area / (scale * scale))))
            const ratio = renderer ? 2 : Math.min(draft ? 0.85 : 2, Math.max(0.3, limit))
            const w = Math.round(width * ratio), h = Math.round(height * ratio)
            if (renderer) {
                if (canvas.width !== w || canvas.height !== h) renderer.setSize(w, h, false)
                renderer.render(scene, camera)
            } else {
                if (canvas.width !== w) canvas.width = w
                if (canvas.height !== h) canvas.height = h
                renderSoftware(canvas, meshes, camera)
            }
        }
        const schedule = () => {
            cancelAnimationFrame(frame)
            frame = requestAnimationFrame(() => render(true))
            window.clearTimeout(refine)
            if (!renderer) refine = window.setTimeout(() => render(), 120)
        }
        const resize = new ResizeObserver(() => render())
        resize.observe(host)
        controls.addEventListener('change', schedule)
        return () => {
            resize.disconnect()
            cancelAnimationFrame(frame)
            window.clearTimeout(refine)
            controls.removeEventListener('change', schedule)
            controls.dispose()
            meshes.forEach(mesh => { mesh.geometry.dispose(); mesh.material.dispose() })
            shadow.remove()
            canvas.remove()
            renderer?.dispose()
        }
    }, [objects])
    return <figure>
        <div role='img' aria-label={title || '3D scene'} ref={ref}
            className='relative aspect-[4/3] max-h-96 cursor-grab overflow-hidden rounded-xl bg-ui-raised active:cursor-grabbing'
            style={{ backgroundImage: 'radial-gradient(ellipse at 50% 32%, #94a3b833, transparent 78%)' }} />
        <figcaption className='mt-2 flex justify-between text-xs text-ui-muted'>
            Drag to rotate
            <button type='button' aria-label='Reset view' title='Reset view' className='rounded-lg p-1.5 hover:bg-ui-raised hover:text-ui-text' onClick={() => reset.current?.()}>
                <RotateCcw size={14} aria-hidden='true' />
            </button>
        </figcaption>
    </figure>
}
