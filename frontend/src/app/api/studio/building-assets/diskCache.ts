import { mkdir, readFile, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'

const directory = join(tmpdir(), 'hanasand-studio-assets-v1')
const maxBytes = 1024 * 1024 * 1024
let trimQueue = Promise.resolve()
const validId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(glb|json|png|webp|jpg)$/i.test(id)

export async function readCachedAsset(id: string) {
    if (!validId(id)) return undefined
    try {
        const content = await readFile(join(directory, id))
        const end = content.indexOf(10)
        if (end < 1 || end > 200) return undefined
        const type = content.subarray(0, end).toString('utf8')
        const data = content.subarray(end + 1)
        if (!data.length || !/^[\w.+-]+\/[\w.+-]+$/.test(type)) return undefined
        return { body: data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer, type }
    } catch { return undefined }
}

async function trimDiskCache() {
    const names = (await readdir(directory)).filter(validId)
    const files = await Promise.all(names.map(async name => {
        try { const info = await stat(join(directory, name)); return { name, size: info.size, time: info.mtimeMs } } catch { return undefined }
    }))
    const existing = files.filter((entry): entry is NonNullable<typeof entry> => !!entry).sort((a, b) => a.time - b.time)
    let bytes = existing.reduce((sum, entry) => sum + entry.size, 0)
    for (const entry of existing) {
        if (bytes <= maxBytes) break
        try { await unlink(join(directory, entry.name)); bytes -= entry.size } catch { /* Another process may have evicted it. */ }
    }
}

export async function writeCachedAsset(id: string, asset: { body: ArrayBuffer, type: string }) {
    if (!validId(id) || !/^[\w.+-]+\/[\w.+-]+$/.test(asset.type)) return
    const temp = join(directory, `${id}.${randomUUID()}.tmp`)
    try {
        await mkdir(directory, { recursive: true })
        await writeFile(temp, Buffer.concat([Buffer.from(`${asset.type}\n`), Buffer.from(asset.body)]))
        await rename(temp, join(directory, id))
        trimQueue = trimQueue.then(trimDiskCache).catch(() => {})
        await trimQueue
    } catch { await unlink(temp).catch(() => {}) }
}
