import { webStorage } from './webStorage'
import { createHash } from 'node:crypto'
import type { CodeInventory, CodeItem } from './codeReviewTypes'

type FileRow = { path: string, sha256: string, review_hash: string, revision: string, deleted: number, content?: string }
function toItem(row: FileRow): CodeItem {
    const kind = row.path.endsWith('.sql') ? 'database' : row.path.startsWith('frontend/') ? 'frontend'
        : row.path.startsWith('api/') ? 'api' : 'source'
    return {
        id: 'source:' + row.path, kind, title: row.path, file: row.path,
        sha256: row.sha256, reviewHash: row.review_hash, content: row.content,
        changedAtCommit: row.revision, deleted: Boolean(row.deleted),
    }
}

export function openReviewFiles(db = webStorage()) {
    let cached: CodeInventory | undefined
    async function read(id?: string, versionOnly = false): Promise<CodeInventory> {
        return db.begin(async tx => {
            await tx`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY`
            const revision = (await tx`SELECT revision FROM web_assets.checkpoint WHERE id=1`)[0]?.revision
            if (!revision) throw new Error('The first source import is still running.')
            if (!id && !versionOnly && cached && cached.revision === revision) return cached
            const hash = createHash('sha256').update(revision).digest('hex')
            const data: CodeInventory = { version: 1, revision, hash, nodes: [] }
            if (id) {
                const row = id.startsWith('source:') && (await tx`SELECT * FROM web_assets.files WHERE path=${id.slice(7)}`)[0]
                if (row) data.nodes.push(toItem(row))
            } else if (!versionOnly) {
                data.nodes = (await tx`SELECT path,sha256,review_hash,revision,deleted FROM web_assets.files ORDER BY path`).map(toItem)
                cached = data
            }
            return data
        })
    }
    async function previous(file: string, version: string) {
        const [row] = await db`SELECT * FROM web_assets.review_versions WHERE path=${file} AND review_hash=${version}`
        return row ? toItem(row) : undefined
    }
    return { read, previous }
}
