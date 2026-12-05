import { readFile } from 'node:fs/promises'
import { withTransaction } from '#db'
import { insertStudioBuilding, prepareStudioBuilding } from './studioBuildingPublisher.ts'

// Keep the bootstrap in the same database-backed format used by new buildings.
export async function seedDispatchPost() {
    const root = new URL('../../../assets/studio/', import.meta.url)
    const [metadataBytes, model, artwork] = await Promise.all([
        readFile(new URL('dispatch-post-metadata.json', root)),
        readFile(new URL('dispatch-post.json', root)),
        readFile(new URL('dispatch-post.png', root)),
    ])
    const metadata = JSON.parse(metadataBytes.toString('utf8')) as Record<string, unknown>
    delete metadata.id
    const prepared = prepareStudioBuilding({ id: 'dispatch-post', metadata, model: { bytes: model, extension: '.json' }, artwork: { bytes: artwork, extension: '.png' } })
    return withTransaction(query => insertStudioBuilding(query, prepared))
}
