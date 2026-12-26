import { createHash } from 'node:crypto'
import type { CodeInventory, CodeItem } from './codeReviewTypes'

type FileRow = { path: string, sha256: string, review_hash: string, revision: string, deleted: number, content?: string }
type Query<T> = { get(...args: string[]): T | null, all(): T[] }
type Reader = {
    query<T>(sql: string): Query<T>
    transaction<T>(fn: () => T): () => T
    close(): void
}

function toItem(row: FileRow): CodeItem {
    const kind = row.path.endsWith('.sql') ? 'database' : row.path.startsWith('frontend/') ? 'frontend'
        : row.path.startsWith('api/') ? 'api' : 'source'
    return {
        id: 'source:' + row.path, kind, title: row.path, file: row.path,
        sha256: row.sha256, reviewHash: row.review_hash, content: row.content,
        changedAtCommit: row.revision, deleted: Boolean(row.deleted),
    }
}

// The release image runs Bun. Load its built-in SQLite driver only on the server at request time.
export function openReviewFiles(path: string) {
    const sqlite = process.getBuiltinModule('bun:sqlite') as { Database: new(path: string, options: { readonly: boolean }) => Reader }
    const db = new sqlite.Database(path, { readonly: true })
    db.query('PRAGMA busy_timeout=1500').get()
    const head = db.query<{revision: string}>('SELECT revision FROM checkpoint WHERE id=1')
    const listing = db.query<FileRow>('SELECT path, sha256, review_hash, revision, deleted FROM files ORDER BY path')
    const detail = db.query<FileRow>('SELECT * FROM files WHERE path=?')
    let cached: CodeInventory | undefined
    function read(id?: string, versionOnly = false): CodeInventory {
        return db.transaction(() => {
            const revision = head.get()?.revision
            if (!revision) throw new Error('The first source import is still running.')
            if (!id && !versionOnly && cached?.revision === revision) return cached
            const hash = createHash('sha256').update(revision).digest('hex')
            const data: CodeInventory = { version: 1, revision, hash, nodes: [] }
            if (id) {
                const row = id.startsWith('source:') && detail.get(id.slice(7))
                if (row) data.nodes.push(toItem(row))
            } else if (!versionOnly) {
                data.nodes = listing.all().map(toItem)
                cached = data
            }
            return data
        })()
    }
    function previous(file: string, version: string) {
        const row = db.query<FileRow>('SELECT * FROM review_versions WHERE path=? AND review_hash=?').get(file, version)
        return row ? toItem(row) : undefined
    }
    return { read, previous, close: () => db.close() }
}
