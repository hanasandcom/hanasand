import { readFile } from 'node:fs/promises'
import { withTransaction } from '#db'
import { insertStudioBuilding, prepareStudioBuilding } from './studioBuildingPublisher.ts'

const decorations = [
    { id: 'stone-statue', name: 'Stone Statue', materials: ['stone'], features: ['A small stone monument', '2 × 2 tile footprint'] },
    { id: 'hero-statue', name: 'Hero Statue', materials: ['stone'], features: ['A monument to a village hero', '2 × 2 tile footprint'] },
    { id: 'small-tree', name: 'Small Tree', materials: ['timber', 'foliage'], features: ['A small ornamental tree', 'One-tile footprint'] },
    { id: 'flower-bed', name: 'Flower Bed', materials: ['soil', 'flowers'], features: ['A planted flower bed', 'One-tile footprint'] },
] as const

function modelInfo(bytes: Buffer) {
    if (bytes.toString('ascii', 0, 4) !== 'glTF' || bytes.readUInt32LE(4) !== 2 || bytes.readUInt32LE(8) !== bytes.length) throw new Error('Invalid decoration GLB')
    const jsonLength = bytes.readUInt32LE(12)
    const manifest = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8').trim()) as {
        accessors?: { count: number; min?: number[]; max?: number[] }[]
        meshes?: { primitives: { indices?: number, attributes: { POSITION: number } }[] }[]
        buffers?: { uri?: string }[]
        images?: { uri?: string }[]
    }
    if ([...(manifest.buffers ?? []), ...(manifest.images ?? [])].some(asset => asset.uri && !asset.uri.startsWith('data:'))) throw new Error('Decoration GLB must embed all textures')
    const primitives = (manifest.meshes ?? []).flatMap(mesh => mesh.primitives)
    const triangles = primitives.reduce((sum, primitive) => {
        const indexCount = primitive.indices === undefined ? manifest.accessors?.[primitive.attributes.POSITION]?.count : manifest.accessors?.[primitive.indices]?.count
        return sum + (indexCount ?? 0) / 3
    }, 0)
    if (!Number.isSafeInteger(triangles) || triangles <= 0) throw new Error('Decoration GLB has no valid triangles')
    const positions = primitives.map(primitive => manifest.accessors?.[primitive.attributes.POSITION]).filter((value): value is { count: number; min?: number[]; max?: number[] } => !!value && !!value.min && !!value.max)
    if (!positions.length) throw new Error('Decoration GLB has no position bounds')
    const translation = (manifest as { nodes?: { mesh?: number; translation?: number[] }[] }).nodes?.find(node => node.mesh !== undefined)?.translation ?? [0, 0, 0]
    return {
        triangles,
        bounds: {
            min: [0, 1, 2].map(axis => Math.min(...positions.map(position => position.min![axis] + (translation[axis] ?? 0)))),
            max: [0, 1, 2].map(axis => Math.max(...positions.map(position => position.max![axis] + (translation[axis] ?? 0)))),
        },
    }
}

// A decoration catalog record, every level mesh and every level artwork are
// written in one transaction. Only statues receive ten upgrade variants.
export async function seedDecorations() {
    const root = new URL('../../../assets/studio/', import.meta.url)
    for (const item of decorations) {
        const levelCount = item.id === 'hero-statue' || item.id === 'stone-statue' ? 10 : 1
        const levelAssets = await Promise.all(Array.from({ length: levelCount }, async (_, index) => {
            const level = index + 1
            const suffix = String(level).padStart(2, '0')
            const [model, artwork] = await Promise.all([
                readFile(new URL(`generated/${item.id}-level-${suffix}.glb`, root)),
                readFile(new URL(item.id === 'hero-statue' || item.id === 'stone-statue' ? `generated/${item.id}-level-${suffix}.png` : `${item.id}.png`, root)),
            ])
            return { level, model, artwork, ...modelInfo(model) }
        }))
        const additionalAssets: Record<string, { bytes: Buffer; extension: '.glb' | '.png' }> = {}
        for (const asset of levelAssets.slice(1)) {
            additionalAssets[`model_url_${asset.level}`] = { bytes: asset.model, extension: '.glb' }
            additionalAssets[`artwork_url_${asset.level}`] = { bytes: asset.artwork, extension: '.png' }
        }
        const levelOne = levelAssets[0]
        const metadata = {
            name: item.name,
            buildingType: 'decoration',
            mesh: '{model_url}',
            triangles: levelOne.triangles,
            materials: item.materials,
            features: item.features,
            bounds: levelOne.bounds,
            variants: levelAssets.map(asset => ({
                level: asset.level,
                mesh: asset.level === 1 ? '{model_url}' : `{model_url_${asset.level}}`,
                triangles: asset.triangles,
            })),
            levels: Object.fromEntries(levelAssets.map(asset => [String(asset.level), {
                artwork: asset.level === 1 ? '{artwork_url}' : `{artwork_url_${asset.level}}`,
            }])),
        }
        const prepared = prepareStudioBuilding({
            id: item.id,
            metadata,
            model: { bytes: levelOne.model, extension: '.glb' },
            artwork: { bytes: levelOne.artwork, extension: '.png' },
            additionalAssets,
        })
        await withTransaction(query => insertStudioBuilding(query, prepared, true))
    }
}
