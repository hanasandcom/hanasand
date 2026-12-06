import { createHash } from 'node:crypto'
import type { queryOnce } from '#db'

type Query = typeof queryOnce
type Asset = { bytes: Buffer; extension: '.json' | '.glb' | '.png' | '.jpg' | '.webp' }
type StudioInput = { id: string; metadata: Record<string, unknown>; model: Asset; artwork: Asset; additionalAssets?: Record<string, Asset> }
const mediaTypes: Record<Asset['extension'], string> = { '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' }

function identifyAsset(id: string, asset: Asset) {
    const { bytes, extension } = asset
    if (!bytes.length || bytes.length > 52_428_800) throw new Error('Studio asset size is invalid')
    if (extension === '.json') {
        const model = JSON.parse(bytes.toString('utf8')) as { parts?: { vertices?: unknown; indices?: unknown; texture?: unknown }[] }
        if (!Array.isArray(model.parts) || model.parts.length === 0) throw new Error('Invalid JSON building model')
        for (const part of model.parts) {
            if (!Array.isArray(part.vertices) || !part.vertices.length || !Array.isArray(part.indices) || !part.indices.length || part.indices.length % 3 !== 0) throw new Error('Invalid model geometry')
            if (!part.vertices.every(vertex => Array.isArray(vertex) && vertex.length >= 12 && vertex.every(value => typeof value === 'number' && Number.isFinite(value)))) throw new Error('Invalid model vertices')
            if (!part.indices.every(index => Number.isInteger(index) && index >= 0 && index < (part.vertices as unknown[]).length)) throw new Error('Invalid model indices')
            if (part.texture !== undefined && part.texture !== null && (typeof part.texture !== 'string' || !/^[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp)$/.test(part.texture))) throw new Error('Invalid model texture name')
        }
    } else if (extension === '.glb') {
        if (bytes.length < 20 || bytes.toString('ascii', 0, 4) !== 'glTF' || bytes.readUInt32LE(4) !== 2 || bytes.readUInt32LE(8) !== bytes.length) throw new Error('Invalid GLB model')
        const size = bytes.readUInt32LE(12)
        if (bytes.toString('ascii', 16, 20) !== 'JSON' || size > bytes.length - 20) throw new Error('Invalid GLB JSON chunk')
        const manifest = JSON.parse(bytes.subarray(20, 20 + size).toString('utf8').trim()) as { buffers?: { uri?: string }[]; images?: { uri?: string }[] }
        if ([...(manifest.buffers ?? []), ...(manifest.images ?? [])].some(item => item.uri && !item.uri.startsWith('data:'))) throw new Error('GLB assets must be embedded')
    } else if (extension === '.png' && !bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) throw new Error('Invalid PNG artwork')
    else if (extension === '.jpg' && !(bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255)) throw new Error('Invalid JPEG artwork')
    else if (extension === '.webp' && !(bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP')) throw new Error('Invalid WebP artwork')
    const sha256 = createHash('sha256').update(bytes).digest('hex')
    const namespace = Buffer.from('6ba7b8119dad11d180b400c04fd430c8', 'hex')
    const hash = createHash('sha1').update(namespace).update(`hanasand:studio:${id}:${sha256}`).digest()
    hash[6] = (hash[6] & 15) | 80
    hash[8] = (hash[8] & 63) | 128
    const hex = hash.subarray(0, 16).toString('hex')
    const uuid = `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`
    return { uuid, sha256, mediaType: mediaTypes[extension], bytes, url: `/api/studio/building-assets/${uuid}${extension}` }
}

export function prepareStudioBuilding(input: StudioInput) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(input.id)) throw new Error('Invalid Studio building id')
    if (typeof input.metadata.name !== 'string' || !input.metadata.name) throw new Error('Building name is required')
    if (!Number.isSafeInteger(input.metadata.triangles) || (input.metadata.triangles as number) <= 0) throw new Error('Triangle count is required')
    if (!Array.isArray(input.metadata.features) || !input.metadata.features.every(value => typeof value === 'string') || !Array.isArray(input.metadata.materials) || !input.metadata.materials.every(value => typeof value === 'string')) throw new Error('Building features and materials must be lists')
    const bounds = input.metadata.bounds as { min?: unknown; max?: unknown } | undefined
    if (!bounds || ![bounds.min, bounds.max].every(axis => Array.isArray(axis) && axis.length === 3 && axis.every(value => typeof value === 'number' && Number.isFinite(value)))) throw new Error('Building bounds are required')
    if (!['.json', '.glb'].includes(input.model.extension) || !['.png', '.jpg', '.webp'].includes(input.artwork.extension)) throw new Error('Invalid model or artwork type')
    const identified = new Map<string, ReturnType<typeof identifyAsset>>([
        ['model_url', identifyAsset(input.id, input.model)],
        ['artwork_url', identifyAsset(input.id, input.artwork)],
    ])
    for (const [key, asset] of Object.entries(input.additionalAssets ?? {})) {
        if (!/^(?:model|artwork)_url_(?:[2-9]|10)$/.test(key)) throw new Error(`Invalid Studio asset key: ${key}`)
        identified.set(key, identifyAsset(input.id, asset))
    }
    const raw = JSON.stringify(input.metadata)
    const resolved = raw.replace(/\{((?:model|artwork)_url(?:_(?:[2-9]|10))?)\}/g, (placeholder, key: string) => {
        const asset = identified.get(key)
        if (!asset) throw new Error(`Missing Studio asset for {${key}}`)
        return asset.url
    })
    const metadata = JSON.parse(resolved) as Record<string, unknown>
    if (metadata.mesh !== identified.get('model_url')?.url) throw new Error('Metadata mesh must use {model_url}')
    return { id: input.id, metadata, assets: [...identified.values()] }
}

// Caller supplies a single transaction. Only explicitly maintained decoration
// seeds opt into replacing their catalog record when source assets change.
export async function insertStudioBuilding(query: Query, prepared: ReturnType<typeof prepareStudioBuilding>, replaceExisting = false) {
    await query('SELECT pg_advisory_xact_lock(hashtext($1))', [`studio:${prepared.id}`])
    const existing = await query('SELECT id FROM studio_buildings WHERE id=$1', [prepared.id])
    if (existing.rows.length && !replaceExisting) return false
    for (const asset of prepared.assets) {
        const insertedAsset = await query('INSERT INTO studio_building_assets(id,media_type,data) VALUES($1,$2,decode($3,\'base64\')) ON CONFLICT(id) DO NOTHING RETURNING id', [asset.uuid, asset.mediaType, asset.bytes.toString('base64')])
        if (insertedAsset.rows.length) continue
        const existingAsset = await query('SELECT media_type, encode(sha256(data),\'hex\') AS sha256 FROM studio_building_assets WHERE id=$1', [asset.uuid])
        if (!existingAsset.rows.length || existingAsset.rows[0].media_type !== asset.mediaType || existingAsset.rows[0].sha256 !== asset.sha256) throw new Error(`Studio asset collision: ${asset.uuid}`)
    }
    if (existing.rows.length) {
        await query('UPDATE studio_buildings SET data=$2::jsonb, updated_at=NOW() WHERE id=$1', [prepared.id, JSON.stringify(prepared.metadata)])
        return true
    }
    const inserted = await query('INSERT INTO studio_buildings(id,data) VALUES($1,$2::jsonb) ON CONFLICT(id) DO NOTHING RETURNING id', [prepared.id, JSON.stringify(prepared.metadata)])
    return inserted.rows.length > 0
}
