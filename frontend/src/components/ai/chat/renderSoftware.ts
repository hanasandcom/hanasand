import * as T from 'three'

// Orthographic fallback for devices without WebGL. Resolve visibility per sample,
// including intersecting surfaces and triangles with inconsistent winding.
export function renderSoftware(canvas: HTMLCanvasElement, meshes: T.Mesh[], camera: T.OrthographicCamera) {
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const { width, height } = canvas
    const image = ctx.createImageData(width, height)
    const depth = new Float32Array(width * height).fill(Infinity)
    const projection = new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    const pos = new T.Vector3()
    const normal = new T.Vector3()
    const key = new T.Vector3(4, 7, 3).normalize()
    const eye = camera.position.clone().normalize()
    const half = key.clone().add(eye).normalize()
    for (const mesh of meshes) {
        const { position, normal: normals } = mesh.geometry.attributes
        const index = mesh.geometry.index
        if (!index) continue
        const m = new T.Matrix4().multiplyMatrices(projection, mesh.matrixWorld)
        const n = new T.Matrix3().getNormalMatrix(mesh.matrixWorld)
        const rgb = (mesh.material as T.MeshStandardMaterial).color.clone().convertLinearToSRGB()
        const points = new Float32Array(position.count * 5)
        for (let i = 0; i < position.count; i++) {
            pos.fromBufferAttribute(position, i).applyMatrix4(m)
            normal.fromBufferAttribute(normals, i).applyMatrix3(n).normalize()
            if (normal.dot(eye) < 0) normal.negate()
            const p = 5 * i
            points[p] = (pos.x + 1) * width / 2
            points[p + 1] = (1 - pos.y) * height / 2
            points[p + 2] = pos.z
            points[p + 3] = 0.64 + 0.16 * normal.y + 0.39 * Math.max(0, normal.dot(key))
            points[p + 4] = 60 * Math.pow(Math.max(0, normal.dot(half)), 36) + 26 * Math.pow(1 - normal.dot(eye), 3)
        }
        for (let i = 0; i < index.count; i += 3) {
            const a = 5 * index.getX(i), b = 5 * index.getX(i + 1), c = 5 * index.getX(i + 2)
            const ax = points[a], ay = points[a + 1]
            const bx = points[b] - ax, by = points[b + 1] - ay
            const cx = points[c] - ax, cy = points[c + 1] - ay
            const area = bx * cy - by * cx
            if (Math.abs(area) < 1e-7) continue
            const left = Math.max(0, Math.floor(ax + Math.min(0, bx, cx)))
            const right = Math.min(width, Math.ceil(ax + Math.max(0, bx, cx)))
            const top = Math.max(0, Math.floor(ay + Math.min(0, by, cy)))
            const bottom = Math.min(height, Math.ceil(ay + Math.max(0, by, cy)))
            for (let y = top; y < bottom; y++) {
                for (let x = left; x < right; x++) {
                    const u = ((x + 0.5 - ax) * cy - (y + 0.5 - ay) * cx) / area
                    const v = (bx * (y + 0.5 - ay) - by * (x + 0.5 - ax)) / area
                    const w = 1 - u - v
                    if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue
                    const z = points[a + 2] * w + points[b + 2] * u + points[c + 2] * v
                    const k = y * width + x
                    if (z >= depth[k]) continue
                    depth[k] = z
                    const light = 255 * (points[a + 3] * w + points[b + 3] * u + points[c + 3] * v)
                    const shine = points[a + 4] * w + points[b + 4] * u + points[c + 4] * v
                    image.data[4 * k] = rgb.r * light + shine
                    image.data[4 * k + 1] = rgb.g * light + shine
                    image.data[4 * k + 2] = rgb.b * light + shine
                    image.data[4 * k + 3] = 255
                }
            }
        }
    }
    ctx.putImageData(image, 0, 0)
}
