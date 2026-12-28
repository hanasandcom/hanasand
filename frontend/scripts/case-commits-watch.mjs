import { syncFiles } from './review-index.mjs'
import fs from 'node:fs/promises'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
process.umask(0o027)
const run = promisify(execFile)
const [repository, output] = process.argv.slice(2)
if (!repository || !output) throw new Error('Usage: case-commits-watch.mjs <bare repository> <published directory>')
await fs.mkdir(output, { recursive: true, mode: 0o750 })
const git = (...args) => run('git', ['--git-dir=' + repository, ...args], {
    timeout: 30000,
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_SSH_COMMAND: 'ssh -o BatchMode=yes -o ConnectTimeout=10' },
})
async function write(name, value) {
    const temporary = path.join(output, name + '.tmp')
    await fs.writeFile(temporary, JSON.stringify(value), { mode: 0o640 })
    await fs.rename(temporary, path.join(output, name))
}
let commitsRevision = ''
try {
    commitsRevision = JSON.parse(await fs.readFile(path.join(output, 'commits.json'), 'utf8')).revision || ''
} catch { /* The first scan creates the commit list. */ }
async function latest() {
    const revisions = [], failed = []
    for (const remote of ['origin', 'github']) {
        try {
            await git('fetch', '--quiet', '--no-tags', '--no-write-fetch-head', remote, '+refs/heads/main:refs/remotes/' + remote + '/main')
            revisions.push((await git('rev-parse', 'refs/remotes/' + remote + '/main')).stdout.trim())
        } catch { failed.push(remote) }
    }
    if (!revisions.length) throw new Error('Neither Git remote could be reached. Retrying automatically.')
    let revision = revisions[0]
    for (const candidate of revisions.slice(1)) if (candidate !== revision) {
        try { await git('merge-base', '--is-ancestor', revision, candidate); revision = candidate }
        catch {
            try { await git('merge-base', '--is-ancestor', candidate, revision) }
            catch { throw new Error('The Git mirrors have diverged. Resolve main before commit history can advance.') }
        }
    }
    return { revision, warning: failed.length ? 'Could not check ' + failed.join(' and ') + '. Retrying automatically.' : undefined }
}
const storage = process.env.REVIEW_TEST_DATABASE_URL ? new Bun.SQL(process.env.REVIEW_TEST_DATABASE_URL) : new Bun.SQL({ hostname: '127.0.0.1', port: 3002, database: 'hanasand',
    username: 'review_indexer', password: process.env.REVIEW_PG_PASSWORD, max: 1 })
async function scan() {
    const { revision, warning } = await latest()
    if (revision !== commitsRevision) {
        await write('status.json', { phase: 'indexing', revision, checkedAt: new Date().toISOString(), warning })
    }
    await syncFiles(repository, storage, revision)
    if (revision !== commitsRevision) {
        const range = commitsRevision && await isAncestor(commitsRevision, revision) ? `${commitsRevision}..${revision}` : revision
        const fields = (await git('log', '-z', '--format=%H%x00%an%x00%cI%x00%s', range)).stdout.split('\0')
        const commits = []
        for (let index = 0; index + 3 < fields.length; index += 4) {
            commits.push({ external_id: fields[index], author: fields[index + 1], updated_at: fields[index + 2], title: fields[index + 3] })
        }
        const repositories = []
        for (const remote of ['origin', 'github']) {
            const raw = (await git('remote', 'get-url', remote)).stdout.trim().replace(/^git@([^:]+):/, 'https://$1/')
            const url = new URL(raw)
            repositories.push(`https://${url.hostname}${url.pathname.replace(/\.git$/, '').replace(/\/$/, '')}`)
        }
        const previousCommits = commitsRevision && await isAncestor(commitsRevision, revision) ? await readCommits() : []
        await write('commits.json', { revision, repositories, commits: [...commits, ...previousCommits] })
        commitsRevision = revision
    }
    await write('status.json', { phase: 'ready', revision: commitsRevision, checkedAt: new Date().toISOString(), warning })
}

async function isAncestor(older, newer) {
    try { await git('merge-base', '--is-ancestor', older, newer); return true } catch { return false }
}

async function readCommits() {
    try { return JSON.parse(await fs.readFile(path.join(output, 'commits.json'), 'utf8')).commits || [] } catch { return [] }
}

while (true) {
    try { await scan() }
    catch (error) {
        await write('status.json', {
            phase: 'error', revision: commitsRevision, checkedAt: new Date().toISOString(),
            error: error instanceof Error ? error.message : 'Git synchronization failed.',
        })
        console.error('Git synchronization failed; retrying.')
    }
    await new Promise(resolve => setTimeout(resolve, 3000))
}
