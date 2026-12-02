import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { dirname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const buildings = resolve(dirname(fileURLToPath(import.meta.url)), '../public/buildings')

function validGlb(bytes) {
    if (bytes.length < 20 || bytes.toString('ascii', 0, 4) !== 'glTF' || bytes.readUInt32LE(4) !== 2 || bytes.readUInt32LE(8) !== bytes.length) return false
    const length = bytes.readUInt32LE(12)
    if (length > bytes.length - 20 || bytes.toString('ascii', 16, 20) !== 'JSON') return false
    try {
        const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + length).trim())
        return gltf.asset?.version === '2.0' && Array.isArray(gltf.meshes) && gltf.meshes.some(mesh => mesh.primitives?.length > 0)
            && !(gltf.buffers ?? []).some(buffer => buffer.uri) && !(gltf.images ?? []).some(image => image.uri)
    } catch { return false }
}

export async function checkReferenceModels(manifest, root = buildings) {
    const errors = []
    if (manifest?.format !== 'studio-reviewed-reference-models-v1' || !Array.isArray(manifest.models)) return ['Invalid model manifest']
    const seen = new Set()
    for (const model of manifest.models) {
        if (!model || typeof model !== 'object' || Array.isArray(model)) { errors.push('Invalid model entry'); continue }
        const { reference, mesh, triangles, sha256, sourceCommit, review, status } = model
        const tag = typeof reference === 'string' ? reference : '(unknown reference)'
        if (!/^[a-z0-9_]+-(?:0|[1-9]|10)$/.test(reference ?? '') || seen.has(reference)) { errors.push(`${tag}: invalid or duplicate reference`); continue }
        seen.add(reference)
        if (status !== 'reviewed' || !Number.isSafeInteger(triangles) || triangles < 1 || !/^[a-f0-9]{64}$/.test(sha256 ?? '') || !/^[a-f0-9]{40}$/.test(sourceCommit ?? '') || typeof review !== 'string' || !review.trim()) errors.push(`${tag}: missing reviewed model evidence`)
        if (typeof mesh !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9/_-]*\.glb$/.test(mesh) || !resolve(root, mesh).startsWith(resolve(root) + sep)) { errors.push(`${tag}: invalid GLB path`); continue }
        try {
            await readFile(resolve(root, 'reference-sprites', `${reference}.png`))
            const bytes = await readFile(resolve(root, mesh))
            if (createHash('sha256').update(bytes).digest('hex') !== sha256) errors.push(`${tag}: checksum mismatch`)
            if (!validGlb(bytes)) errors.push(`${tag}: invalid or non-self-contained GLB`)
        } catch { errors.push(`${tag}: reference or model file missing`) }
    }
    return errors
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const manifest = JSON.parse(await readFile(resolve(buildings, 'reference-models.json'), 'utf8'))
    const errors = await checkReferenceModels(manifest)
    if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1 }
    else console.log(`Checked ${manifest.models.length} reviewed reference models`)
}
