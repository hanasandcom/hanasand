/** Prepare or publish a database-backed Studio building without a frontend deploy.
 *
 * bun scripts/publish-studio-building.ts METADATA.json MODEL.json|glb ART.png|jpg|webp [--apply]
 * Configure the API's existing PostgreSQL environment; never pass passwords as arguments.
 * Without --apply this validates the files and prints the asset URLs without writing.
 * Existing catalog rows are preserved; updates require a separate reviewed migration.
 */
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { insertStudioBuilding, prepareStudioBuilding } from '../src/utils/db/studioBuildingPublisher.ts'

const [metadataPath, modelPath, artworkPath, flag, ...extra] = process.argv.slice(2)
if (!metadataPath || !modelPath || !artworkPath || extra.length || (flag !== undefined && flag !== '--apply')) throw new Error('Usage: METADATA MODEL ARTWORK [--apply]')
const modelExt = extname(modelPath).toLowerCase()
const artworkExt = extname(artworkPath).toLowerCase()
if (modelExt !== '.json' && modelExt !== '.glb') throw new Error('Model must be .json or .glb')
if (artworkExt !== '.png' && artworkExt !== '.jpg' && artworkExt !== '.webp') throw new Error('Artwork must be .png, .jpg or .webp')
const [raw, model, artwork] = await Promise.all([readFile(metadataPath), readFile(modelPath), readFile(artworkPath)])
const metadata = JSON.parse(raw.toString('utf8')) as Record<string, unknown>
if (typeof metadata.id !== 'string') throw new Error('Metadata id is required')
const id = metadata.id
delete metadata.id
const prepared = prepareStudioBuilding({ id, metadata, model: { bytes: model, extension: modelExt }, artwork: { bytes: artwork, extension: artworkExt } })
console.log(JSON.stringify({ id, assets: prepared.assets.map(({ uuid, sha256, url }) => ({ uuid, sha256, url })) }, null, 2))
if (flag === '--apply') {
    const { withTransaction, closeDatabase } = await import('#db')
    try {
        const inserted = await withTransaction(query => insertStudioBuilding(query, prepared))
        console.log(inserted ? 'Published.' : 'Existing catalog entry preserved; nothing changed.')
    } finally { await closeDatabase() }
} else console.log('Dry run; no database changes. Use --apply to publish.')
