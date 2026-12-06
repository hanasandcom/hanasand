import { readFile } from 'node:fs/promises'
import { withTransaction } from '#db'
import { insertStudioBuilding, prepareStudioBuilding } from './studioBuildingPublisher.ts'

const decorations = [
    { id: 'stone-statue', name: 'Stone Statue', materials: ['stone'], features: ['A small stone monument', '2 × 2 tile footprint'] },
    { id: 'hero-statue', name: 'Hero Statue', materials: ['stone'], features: ['A monument to a village hero', '2 × 2 tile footprint'] },
    { id: 'small-tree', name: 'Small Tree', materials: ['timber', 'foliage'], features: ['A small ornamental tree', 'One-tile footprint'] },
    { id: 'flower-bed', name: 'Flower Bed', materials: ['soil', 'flowers'], features: ['A planted flower bed', 'One-tile footprint'] },
] as const

type Model = { bounds: { min: number[], max: number[] }, parts: { indices: number[] }[] }

// A catalog record and its artwork and mesh are committed together. Existing
// curated records are left untouched by the publisher.
export async function seedDecorations() {
    const root = new URL('../../../assets/studio/', import.meta.url)
    for (const item of decorations) {
        const [model, artwork] = await Promise.all([
            readFile(new URL(`${item.id}.json`, root)),
            readFile(new URL(`${item.id}.png`, root)),
        ])
        const parsed = JSON.parse(model.toString('utf8')) as Model
        const triangles = parsed.parts.reduce((sum, part) => sum + part.indices.length / 3, 0)
        const metadata = {
            name: item.name,
            buildingType: 'decoration',
            mesh: '{model_url}',
            triangles,
            materials: item.materials,
            features: item.features,
            bounds: parsed.bounds,
            variants: [{ level: 1, mesh: '{model_url}', triangles }],
            levels: { '1': { artwork: '{artwork_url}' } },
        }
        const prepared = prepareStudioBuilding({ id: item.id, metadata, model: { bytes: model, extension: '.json' }, artwork: { bytes: artwork, extension: '.png' } })
        await withTransaction(query => insertStudioBuilding(query, prepared))
    }
}
