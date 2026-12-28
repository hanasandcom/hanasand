import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'

const sha = value => createHash('sha256').update(value).digest('hex')
const excluded = new Set([
    'node_modules', 'dist', 'build', 'out', 'target', 'coverage', 'vendor', 'vendor-cache', '.next', '.venv',
    '.git', '__pycache__', '.cache', '.output', '.turbo', 'generated', 'bundles', 'generatedsearchroutes',
])
const privateFiles = /(^|\/)(\.env|\.npmrc|\.ssh|secrets?|credentials?|private[-_]?keys?|id_(rsa|ed25519|ecdsa))([./_-]|$)/i
const generated = /(?:\.min\.|\.generated\.|\.bundle\.|generatedSearchRoutes|staticArticles\.json|package-lock\.json|\.map$)/i
const extensions = new Set((
    'ts tsx mts cts js jsx mjs cjs css scss html py swift sql sh bash zsh c cc cpp cxx hpp h cu cuh glsl vert frag rs ' +
    'go java kt rb php vue svelte cmake jinja md mdx toml nix wgsl json yaml yml tex bib'
).split(' '))

export function sourcePath(file) {
    if (file.length > 1990 || privateFiles.test(file) || generated.test(file)) return false
    if (file.toLowerCase().split('/').some(part => excluded.has(part))) return false
    return extensions.has(file.split('.').pop().toLowerCase())
        || /(^|\/)(?:Dockerfile(?:\.[^/]+)?|[^/]+\.Dockerfile|Makefile|CMakeLists\.txt)$/.test(file)
}

function changedFiles(git, previous, revision) {
    const changes = new Map()
    if (!previous) {
        for (const entry of git('ls-tree', '--full-tree', '-rz', revision).split('\0')) {
            const match = /^100[0-7]{3} blob ([0-9a-f]+)\t([\s\S]+)$/.exec(entry)
            if (match && sourcePath(match[2])) changes.set(match[2], { blob: match[1], revision, deleted: 0 })
        }
        return changes
    }
    // Walk every mainline commit. A simple endpoint diff loses edits followed by a revert.
    git('merge-base', '--is-ancestor', previous, revision)
    const fields = git('log', '--first-parent', '--diff-merges=first-parent', '--no-renames', '--no-abbrev',
        '--reverse', '--format=%H', '-z', '--raw', previous + '..' + revision).split('\0')
    let commit
    for (let i = 0; i < fields.length; i++) {
        const line = fields[i].trim()
        if (!line) continue
        if (/^[0-9a-f]{40,64}$/.test(line)) { commit = line; continue }
        const [oldMode, mode, before, after] = line.split(' ')
        const file = fields[++i]
        if (!commit || !oldMode.startsWith(':') || !file || !after) throw new Error('Malformed Git change record')
        if (!sourcePath(file)) continue
        const deleted = !mode.startsWith('100')
        if (deleted && !oldMode.startsWith(':100')) continue
        changes.set(file, { blob: deleted ? before : after, revision: commit, deleted: Number(deleted) })
    }
    return changes
}

function readBatch(repository, entries) {
    const input = entries.map(([, item]) => item.blob + '\n').join('')
    const result = execFileSync('git', ['--git-dir=' + repository, 'cat-file', '--batch'], { input, maxBuffer: 256 * 1024 * 1024 })
    let offset = 0
    return entries.map(([file, item]) => {
        const end = result.indexOf(10, offset)
        const [id, type, size] = result.toString('ascii', offset, end).split(' ')
        if (id !== item.blob || type !== 'blob' || !/^\d+$/.test(size)) throw new Error('Git object unavailable')
        const bytes = result.subarray(end + 1, end + 1 + Number(size))
        offset = end + 2 + bytes.length
        if (bytes.includes(0)) return { file }
        const content = bytes.toString('utf8')
        if (/^(?:\/\/|#|\/\*)\s*(?:@generated|generated (?:by|from)|auto-generated)/i.test(content)) return { file }
        const review = sha([file, item.revision, item.blob, item.deleted].join('\0'))
        return { file, content, hash: sha(bytes), review, ...item }
    })
}

export async function syncFiles(repository, db, revision) {
    if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(revision)) throw new Error('Expected a Git commit ID')
    return db.begin(async tx => {
        await tx`SELECT pg_advisory_xact_lock(hashtext('review-index'))`
        const previous = (await tx`SELECT revision FROM web_assets.checkpoint WHERE id=1`)[0]?.revision
        if (previous === revision) return 0
        const git = (...args) => execFileSync('git', ['--git-dir=' + repository, ...args], {
            encoding: 'utf8', maxBuffer: 128 * 1024 * 1024,
        })
        const entries = [...changedFiles(git, previous, revision)]
        // Archive every version that was visible to reviewers before replacing it.
        // This also covers approvals made while a new revision is being indexed.
        for (let i = 0; i < entries.length; i += 256) {
            const rows = readBatch(repository, entries.slice(i, i + 256))
            const paths = rows.map(row => row.file)
            await tx`INSERT INTO web_assets.review_versions (review_hash,path,sha256,revision,deleted,content)
                SELECT review_hash,path,sha256,revision,deleted,content FROM web_assets.files
                WHERE path IN ${tx(paths)} ON CONFLICT DO NOTHING`
            await tx`DELETE FROM web_assets.files WHERE path IN ${tx(paths)}`
            const values = rows.filter(row => row.content !== undefined).map(row => ({
                path: row.file, content: row.content, sha256: row.hash, review_hash: row.review,
                revision: row.revision, deleted: row.deleted,
            }))
            if (values.length) await tx`INSERT INTO web_assets.files ${tx(values)}`
        }
        await tx`INSERT INTO web_assets.checkpoint VALUES (1, ${revision})
            ON CONFLICT (id) DO UPDATE SET revision=excluded.revision`
        return entries.length
    })
}
