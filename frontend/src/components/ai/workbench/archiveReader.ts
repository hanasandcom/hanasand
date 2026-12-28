// Inflate in small pieces, charging actual bytes, never writing archive paths to disk.
const cache = new WeakMap<File, Promise<File[]>>()
export async function archiveFiles(file: File, budget: { bytes: number, count: number }) {
    const existing = cache.get(file)
    if (existing) return existing
    const job = inflate(file, budget)
    cache.set(file, job)
    try { return await job } catch (error) { cache.delete(file); throw error }
}

async function inflate(file: File, budget: { bytes: number, count: number }) {
    const { Unzip, UnzipInflate } = await import('fflate')
    const files: File[] = []
    const archive = new Unzip(entry => {
        if (--budget.count < 0) throw Error('Archive entry limit')
        if (entry.name.endsWith('/') || entry.name.startsWith('__MACOSX/')) return
        const chunks: BlobPart[] = []
        entry.ondata = (error, bytes, final) => {
            if (error) throw error
            budget.bytes -= bytes.length
            if (budget.bytes < 0) throw Error('Archive size limit')
            chunks.push(bytes.slice().buffer)
            if (final) files.push(new File(chunks, entry.name))
        }
        entry.start()
    })
    archive.register(UnzipInflate)
    const bytes = new Uint8Array(await file.arrayBuffer())
    for (let i = 0; i < bytes.length; i += 4096) archive.push(bytes.subarray(i, i + 4096), i + 4096 >= bytes.length)
    return files
}
