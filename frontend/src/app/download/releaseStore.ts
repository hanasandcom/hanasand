import { verifyRelease } from './verifyRelease'
import { createHash } from 'node:crypto'
import { webStorage } from '../../utils/webStorage'
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { chunkSize, files, roots, targets, versionPattern, type Release } from './releaseFiles'

function newer(a: string, b: string) {
    return a.localeCompare(b, 'en', { numeric: true })
}

export class ReleaseError extends Error {}

export class ReleaseStore {
    constructor(private root: string, private connect = webStorage) {}

    async resolve(parts: string[]) {
        const [path, version, name] = parts
        const binary = parts.length === 3 && path === 'cli-releases' && versionPattern.test(version) && targets.includes(name)
        const manifest = parts.length === 2 && path === 'cli-releases' && version === 'latest.json'
        if (!binary && !manifest && !(parts.length === 1 && roots.includes(path))) return null
        const sql = this.connect()
        const [row] = binary
            ? await sql`SELECT data FROM web_assets.cli WHERE version=${version} AND name=${name}`
            : await sql`SELECT data FROM web_assets.cli WHERE name=${manifest ? version : path}
                ORDER BY string_to_array(version,'.')::integer[] DESC LIMIT 1`
        return row ? Buffer.from(row.data) : null
    }

    async latest(): Promise<Release> {
        const data = await this.resolve(['cli-releases', 'latest.json'])
        if (!data) throw new ReleaseError('Missing manifest.')
        return JSON.parse(data.toString())
    }

    async start() {
        await mkdir(this.root, { recursive: true })
        for (const item of await readdir(this.root)) {
            if (!/^upload-[a-zA-Z0-9]{6}$/.test(item)) continue
            const path = join(this.root, item)
            if (Date.now() - (await stat(path)).mtimeMs > 86400000) await rm(path, { recursive: true, force: true })
        }
        return (await mkdtemp(join(this.root, 'upload-'))).slice(-6)
    }

    private staging(id: string) {
        if (!/^[a-zA-Z0-9]{6}$/.test(id)) throw new ReleaseError('Invalid upload.')
        return join(this.root, 'upload-' + id)
    }

    async chunk(id: string, file: string, index: number, data: Buffer) {
        if (!files.includes(file) || !Number.isInteger(index) || index < 0 || index > 85 ||
            (!targets.includes(file) && index > 0) || !data.length || data.length > chunkSize) {
            throw new ReleaseError('Invalid upload part.')
        }
        await writeFile(join(this.staging(id), file + '.' + index), data, { flag: 'wx' })
    }

    async publish(id: string) {
        const dir = this.staging(id)
        const output = await mkdtemp(join(this.root, 'upload-'))
        try {
            const parts = new Set(await readdir(dir))
            for (const file of files) {
                const buffers = []
                for (let i = 0; parts.delete(file + '.' + i); i++) {
                    buffers.push(await readFile(join(dir, file + '.' + i)))
                }
                if (!buffers.length) throw new ReleaseError('Missing ' + file)
                await writeFile(join(output, file), Buffer.concat(buffers))
            }
            if (parts.size) throw new ReleaseError('Incomplete upload.')
            const release = await validate(output, await this.latest())
            await this.connect().begin(async tx => {
                await tx`SELECT pg_advisory_xact_lock(hashtext('cli-publish'))`
                const [current] = await tx`SELECT version FROM web_assets.cli WHERE name='latest.json'
                    ORDER BY string_to_array(version,'.')::integer[] DESC LIMIT 1`
                if (newer(release.version, current.version) <= 0) throw new ReleaseError('Choose a newer version.')
                for (const file of files) {
                    const bytes = await readFile(join(output, file))
                    await tx`INSERT INTO web_assets.cli(version,name,data) VALUES(${release.version},${file},${bytes})`
                }
            })
            return release.version
        } finally {
            await rm(output, { force: true, recursive: true })
            await rm(dir, { force: true, recursive: true })
        }
    }
}

async function validate(dir: string, previous: Release) {
    const signed = await readFile(join(dir, 'latest.json'), 'utf8')
    const installers = await Promise.all(roots.map(name => readFile(join(dir, name))))
    let manifest: Release
    try {
        manifest = verifyRelease(signed, installers)
    } catch (error) {
        throw new ReleaseError(error instanceof Error ? error.message : 'Invalid release.')
    }
    const { version, assets, history } = manifest
    if (typeof version !== 'string' || !versionPattern.test(version) || newer(version, previous.version) <= 0) {
        throw new ReleaseError('Choose a newer version.')
    }
    const note = history?.[0]?.[1]
    if (!Array.isArray(history) || history[0]?.[0] !== version || history[0].length !== 2 ||
        typeof note !== 'string' || !note.trim() || [...note].some(char => char.charCodeAt(0) < 32) ||
        JSON.stringify(history.slice(1)) !== JSON.stringify(previous.history)) {
        throw new ReleaseError('Check the release notes and previous versions.')
    }
    const shell = await readFile(join(dir, 'install.sh'), 'utf8')
    const windows = await readFile(join(dir, 'install.ps1'), 'utf8')
    const archive = gunzipSync(await readFile(join(dir, 'hanasand-cli.tar.gz')), { maxOutputLength: 1048576 }).toString()
    if (!archive.includes('hanasand-cli/nix-assets.json') || !archive.includes('"' + version + '"')) {
        throw new ReleaseError('Check the Nix archive.')
    }
    for (const target of targets) {
        const bytes = await readFile(join(dir, target))
        const hash = createHash('sha256').update(bytes).digest('hex')
        const script = target.endsWith('.exe') ? windows : shell
        if (bytes.length > 64 * 1024 * 1024 || assets[target]?.size !== bytes.length || assets[target]?.sha256 !== hash ||
            !script.includes('/cli-releases/' + version + '/') || !script.includes(hash) ||
            (target.includes('linux') && !archive.includes(hash))) throw new ReleaseError('Check ' + target)
    }
    return manifest
}

export const store = new ReleaseStore('/var/lib/hanasand-cli')
