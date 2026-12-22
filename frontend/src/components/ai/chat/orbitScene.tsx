import { useEffect, useRef } from 'react'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { SVGRenderer } from 'three/addons/renderers/SVGRenderer.js'
import type { Solid } from './visualization'

function geometry(item: Solid, detail: number) {
    switch (item.type) {
        case 'box': return new T.BoxGeometry()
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

export default function OrbitScene({ objects, title }: { objects: Solid[], title?: string }) {
    const ref = useRef<HTMLDivElement>(null)
    const reset = useRef<() => void>(undefined)
    useEffect(() => {
        const host = ref.current
        if (!host) return
        const canvas = document.createElement('canvas')
        const context = canvas.getContext('webgl2', { antialias: true, alpha: true })
        const renderer = context ? new T.WebGLRenderer({ canvas, context, alpha: true }) : new SVGRenderer()
        if (renderer instanceof T.WebGLRenderer) renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
        const scene = new T.Scene()
        const light = new T.DirectionalLight(0xffffff, 2.1)
        light.position.set(4, 7, 5)
        scene.add(new T.HemisphereLight(0xffffff, 0x999aaa, 1.6), light)
        const group = new T.Group()
        scene.add(group)
        const meshes = objects.map(item => {
            const mesh = new T.Mesh(geometry(item, context ? 40 : 12),
                new T.MeshLambertMaterial({ color: item.color, side: T.DoubleSide }))
            if (item.type !== 'mesh') {
                mesh.position.set(...item.position)
                mesh.scale.set(...item.size)
                const [x, y, z] = item.rotation ?? [0, 0, 0]
                mesh.rotation.set(T.MathUtils.degToRad(x), T.MathUtils.degToRad(y), T.MathUtils.degToRad(z), 'ZYX')
            }
            group.add(mesh)
            return mesh
        })
        const sphere = new T.Box3().setFromObject(group).getBoundingSphere(new T.Sphere())
        const radius = Math.max(sphere.radius, 0.00001)
        group.position.copy(sphere.center).negate()
        const camera = new T.PerspectiveCamera(36, 1, radius / 100, radius * 100)
        camera.position.set(4, 3, 7).setLength(3.6 * radius)
        host.appendChild(renderer.domElement)
        const controls = new OrbitControls(camera, renderer.domElement)
        controls.enablePan = false
        controls.enableZoom = false
        controls.update()
        controls.saveState()
        reset.current = () => controls.reset()
        const render = () => {
            renderer.render(scene, camera)
            if (!context) renderer.domElement.style.backgroundColor = 'transparent'
        }
        const resize = new ResizeObserver(() => {
            if (!host.clientWidth || !host.clientHeight) return
            renderer.setSize(host.clientWidth, host.clientHeight)
            camera.aspect = host.clientWidth / host.clientHeight
            camera.position.setLength(3.6 * radius / Math.min(camera.aspect, 1))
            camera.updateProjectionMatrix()
            render()
        })
        resize.observe(host)
        controls.addEventListener('change', render)
        return () => {
            resize.disconnect()
            controls.removeEventListener('change', render)
            controls.dispose()
            meshes.forEach(mesh => { mesh.geometry.dispose(); mesh.material.dispose() })
            renderer.domElement.remove()
            if (renderer instanceof T.WebGLRenderer) renderer.dispose()
        }
    }, [objects])
    return <figure>
        <div role='img' aria-label={title || '3D scene'} ref={ref}
            className='aspect-[4/3] max-h-96 cursor-grab overflow-hidden rounded-xl bg-ui-raised active:cursor-grabbing' />
        <figcaption className='mt-2 flex justify-between text-xs text-ui-muted'>
            Drag to rotate
            <button type='button' className='underline' onClick={() => reset.current?.()}>Reset view</button>
        </figcaption>
    </figure>
}
