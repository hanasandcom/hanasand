import { afterAll, beforeAll, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import Fastify from 'fastify'
import { downloadAppUpdate, downloadNamedAppUpdate, getAppUpdate, getTauriAppUpdate } from '../../src/handlers/app/get.ts'

const packageBytes = Buffer.from('desktop package contents')
const originalDirectory = process.env.HANASAND_APP_UPDATE_DIR
const overrideNames = ['HANASAND_APP_UPDATE_FILE', 'HANASAND_APP_VERSION', 'HANASAND_APP_CHANNEL', 'HANASAND_APP_RELEASED_AT', 'HANASAND_APP_RELEASE_NOTES', 'HANASAND_APP_UPDATE_SIGNATURE']
const originalOverrides = Object.fromEntries(overrideNames.map(name => [name, process.env[name]]))
let updateDirectory = ''
const app = Fastify({ logger: false })

app.get('/app', getAppUpdate)
app.get('/app/:target/:version', getTauriAppUpdate)
app.get('/app/download', downloadAppUpdate)
app.get('/app/download/:name', downloadNamedAppUpdate)

beforeAll(async () => {
    updateDirectory = await mkdtemp(path.join(os.tmpdir(), 'app-update-'))
    process.env.HANASAND_APP_UPDATE_DIR = updateDirectory
    for (const name of overrideNames) delete process.env[name]
    await writeFile(path.join(updateDirectory, 'Hanasand.dmg'), packageBytes)
    await writeFile(path.join(updateDirectory, 'latest.json'), JSON.stringify({
        version: '2.4.0',
        notes: 'Improved desktop startup.',
        pub_date: '2026-10-01T12:00:00.000Z',
        platforms: { 'darwin-aarch64': { signature: 'release-signature', url: 'https://updates.example/Hanasand.dmg' } },
    }))
})

afterAll(async () => {
    await app.close()
    if (originalDirectory === undefined) delete process.env.HANASAND_APP_UPDATE_DIR
    else process.env.HANASAND_APP_UPDATE_DIR = originalDirectory
    for (const name of overrideNames) {
        const value = originalOverrides[name]
        if (value === undefined) delete process.env[name]
        else process.env[name] = value
    }
    if (updateDirectory) await rm(updateDirectory, { recursive: true, force: true })
})

test('update feeds and package downloads share manifest metadata and file hash', async () => {
    const desktop = await app.inject('/app?platform=macOS&version=2.3.0')
    expect(desktop.statusCode).toBe(200)
    expect(desktop.headers['cache-control']).toBe('no-store')
    expect(desktop.json()).toMatchObject({
        app: 'hanasand-desktop', platform: 'macos', installed_version: '2.3.0', latest_version: '2.4.0',
        update_available: true, channel: 'stable', released_at: '2026-10-01T12:00:00.000Z',
        notes: 'Improved desktop startup.', download_url: 'https://api.hanasand.com/api/app/download/Hanasand.dmg',
        package_size: packageBytes.length, sha256: createHash('sha256').update(packageBytes).digest('hex'),
    })

    const tauri = await app.inject('/app/darwin-aarch64/2.3.0')
    expect(tauri.statusCode).toBe(200)
    expect(tauri.json()).toEqual({
        version: '2.4.0', notes: 'Improved desktop startup.', pub_date: '2026-10-01T12:00:00.000Z',
        platforms: { 'darwin-aarch64': { signature: 'release-signature', url: 'https://api.hanasand.com/api/app/download/Hanasand.dmg' } },
    })

    const download = await app.inject('/app/download')
    expect(download.statusCode).toBe(200)
    expect(download.body).toBe(packageBytes.toString())
    expect(download.headers['x-hanasand-app-sha256']).toBe(createHash('sha256').update(packageBytes).digest('hex'))
    expect(download.headers['x-hanasand-app-version']).toBe('2.4.0')

    const namedDownload = await app.inject('/app/download/Hanasand.dmg')
    expect(namedDownload.statusCode).toBe(200)
    expect(namedDownload.body).toBe(packageBytes.toString())
})

test('prerelease local installs do not receive older stable updates', async () => {
    const originalVersion = process.env.HANASAND_APP_VERSION
    process.env.HANASAND_APP_VERSION = '0.1.66'
    try {
        const response = await app.inject('/app?version=0.1.127-local')
        expect(response.statusCode).toBe(200)
        expect(response.json()).toMatchObject({ latest_version: '0.1.66', update_available: false })
    } finally {
        if (originalVersion === undefined) delete process.env.HANASAND_APP_VERSION
        else process.env.HANASAND_APP_VERSION = originalVersion
    }
})

test('stable updates newer than a prerelease local install remain available', async () => {
    const originalVersion = process.env.HANASAND_APP_VERSION
    process.env.HANASAND_APP_VERSION = '0.1.128'
    try {
        const response = await app.inject('/app?version=0.1.127-local')
        expect(response.statusCode).toBe(200)
        expect(response.json()).toMatchObject({ latest_version: '0.1.128', update_available: true })
    } finally {
        if (originalVersion === undefined) delete process.env.HANASAND_APP_VERSION
        else process.env.HANASAND_APP_VERSION = originalVersion
    }
})

test('update endpoints retain no-update and invalid package responses', async () => {
    const current = await app.inject('/app/darwin-aarch64/2.4.0')
    expect(current.statusCode).toBe(204)
    const invalid = {
        statusCode: 200,
        payload: undefined as unknown,
        status(code: number) { this.statusCode = code; return this },
        send(payload: unknown) { this.payload = payload; return this },
    }
    await downloadNamedAppUpdate({ params: { name: '../../latest.json' } } as never, invalid as never)
    expect(invalid.statusCode).toBe(400)
    expect(invalid.payload).toEqual({ error: 'Invalid app update package name.' })
})

test('desktop manifest package and environment metadata precedence remain stable', async () => {
    const manifestPackage = Buffer.from('manifest package')
    await writeFile(path.join(updateDirectory, 'Manifest.dmg'), manifestPackage)
    await writeFile(path.join(updateDirectory, 'manifest.json'), JSON.stringify({
        package: 'Manifest.dmg', version: '1.0.0', channel: 'stable', released_at: '2026-09-01T00:00:00.000Z', notes: 'Manifest notes',
    }))
    process.env.HANASAND_APP_VERSION = '3.0.0'
    process.env.HANASAND_APP_CHANNEL = 'preview'
    process.env.HANASAND_APP_RELEASED_AT = '2026-10-10T00:00:00.000Z'
    process.env.HANASAND_APP_RELEASE_NOTES = 'Environment notes'
    try {
        const response = await app.inject('/app?version=2.9.0')
        expect(response.statusCode).toBe(200)
        expect(response.json()).toMatchObject({
            latest_version: '3.0.0', update_available: true, channel: 'preview',
            released_at: '2026-10-10T00:00:00.000Z', notes: 'Environment notes',
            download_url: 'https://api.hanasand.com/api/app/download/Manifest.dmg', package_size: manifestPackage.length,
            sha256: createHash('sha256').update(manifestPackage).digest('hex'),
        })
    } finally {
        for (const name of overrideNames) delete process.env[name]
    }

    const overridePackage = Buffer.from('environment-selected package')
    const overridePath = path.join(updateDirectory, 'Override.dmg')
    await writeFile(overridePath, overridePackage)
    process.env.HANASAND_APP_UPDATE_FILE = overridePath
    try {
        const response = await app.inject('/app')
        expect(response.statusCode).toBe(200)
        expect(response.json()).toMatchObject({
            download_url: 'https://api.hanasand.com/api/app/download/Override.dmg',
            package_size: overridePackage.length,
            sha256: createHash('sha256').update(overridePackage).digest('hex'),
        })
    } finally {
        delete process.env.HANASAND_APP_UPDATE_FILE
    }
})

test('desktop releases isolate platforms and reject missing or mismatched packages', async () => {
    for (const [platform, filename] of Object.entries({
        linux: 'hanasand-desktop_amd64.deb', windows: 'Hanasand-Desktop-x64.exe', 'flutter-macos': 'Hanasand-Desktop-macos.zip',
    })) {
        const url = `/app/download?platform=${platform}`
        const named = `/app/download/${filename}`
        const metadata = `/app?platform=${platform}&version=0.1.0`
        const contents = platform === 'linux' ? 'Hanasand Linux signing check\n' : platform
        const digest = createHash('sha256').update(contents).digest('hex')
        const target = path.join(updateDirectory, filename)
        expect((await app.inject(metadata)).statusCode).toBe(404)
        await writeFile(target, contents)
        expect((await app.inject(named)).statusCode).toBe(404)
        await writeFile(path.join(updateDirectory, `manifest-${platform}.json`), JSON.stringify({
            package: filename, version: '1.0.0', released_at: '2026-12-24T00:00:00Z', sha256: digest,
        }))
        if (platform === 'linux') {
            const signature = Buffer.from('MEUCIAHBG2tO4574cvf5Wou5c8c7MtkK4FAJ/2SHUB2AZdHrAiEAso2uVYVxEYQHdCs21eshqtc1LVmVSs4lcANFEUqAhRI=', 'base64')
            expect((await app.inject(named)).statusCode).toBe(404)
            await writeFile(target + '.sig', 'invalid')
            expect((await app.inject(named + '.sig')).statusCode).toBe(404)
            expect((await app.inject(metadata)).statusCode).toBe(404)
            await writeFile(target + '.sig', signature)
            expect((await app.inject(named + '.sig')).rawPayload.equals(signature)).toBe(true)
            expect((await app.inject(metadata)).json().signature_url.endsWith(named + '.sig')).toBe(true)
        }
        expect((await app.inject(metadata)).json()).toMatchObject({ platform, latest_version: '1.0.0', sha256: digest, update_available: true })
        for (const endpoint of [url, named]) {
            const response = await app.inject(endpoint)
            expect(response.body).toBe(contents)
            expect(response.headers['x-hanasand-app-platform']).toBe(platform)
            expect(response.headers['x-hanasand-app-version']).toBe('1.0.0')
        }
        await writeFile(target, 'wrong binary')
        for (const endpoint of [metadata, named, url]) expect((await app.inject(endpoint)).statusCode).toBe(404)
    }
    expect((await app.inject('/app/download?platform=unknown')).statusCode).toBe(404)
    expect((await app.inject('/app/windows-x86_64/0.0.1')).statusCode).toBe(204)
})
