import { createReadStream } from 'node:fs'
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { configuredUpdate, fileMetadata, firstTauriPlatform, updateDirectory } from './updateFiles.ts'

import { packagePlatform, platformRelease } from './platformRelease.ts'

const currentApiBase = process.env.HANASAND_APP_API_BASE || 'https://api.hanasand.com/api'

type AppQuery = {
    platform?: string
    version?: string
}

type AppDownloadQuery = {
    platform?: string
}

type TauriUpdateParams = {
    target: string
    version: string
}

type TauriDownloadParams = {
    name: string
}

function normalizePlatform(platform?: string) {
    return platform?.trim().toLowerCase() || 'macos'
}

function compareVersions(a: string, b: string) {
    const parse = (value: string) => {
        const match = /^(\d+(?:\.\d+)*)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(value.trim())
        if (!match) return null
        return {
            numbers: match[1].split('.').map(part => Number.parseInt(part, 10)),
            prerelease: match[2]?.split('.') ?? null,
        }
    }

    const left = parse(a)
    const right = parse(b)
    if (!left || !right) return 0

    const numberLength = Math.max(left.numbers.length, right.numbers.length)
    for (let index = 0; index < numberLength; index += 1) {
        const diff = (left.numbers[index] || 0) - (right.numbers[index] || 0)
        if (diff !== 0) return diff
    }

    if (!left.prerelease && !right.prerelease) return 0
    if (!left.prerelease) return 1
    if (!right.prerelease) return -1

    const prereleaseLength = Math.max(left.prerelease.length, right.prerelease.length)
    for (let index = 0; index < prereleaseLength; index += 1) {
        const leftPart = left.prerelease[index]
        const rightPart = right.prerelease[index]
        if (leftPart === undefined) return -1
        if (rightPart === undefined) return 1
        if (leftPart === rightPart) continue

        const leftIsNumeric = /^\d+$/.test(leftPart)
        const rightIsNumeric = /^\d+$/.test(rightPart)
        if (leftIsNumeric && rightIsNumeric) {
            const normalizedLeft = leftPart.replace(/^0+/, '') || '0'
            const normalizedRight = rightPart.replace(/^0+/, '') || '0'
            if (normalizedLeft.length !== normalizedRight.length) return normalizedLeft.length - normalizedRight.length
            return normalizedLeft < normalizedRight ? -1 : 1
        }
        if (leftIsNumeric !== rightIsNumeric) return leftIsNumeric ? -1 : 1
        return leftPart < rightPart ? -1 : 1
    }
    return 0
}

function publicBaseURL() {
    return currentApiBase.replace(/\/$/, '')
}

export async function getAppUpdate(req: FastifyRequest<{ Querystring: AppQuery }>, res: FastifyReply) {
    res.header('Cache-Control', 'no-store')
    const platform = normalizePlatform(req.query.platform)
    const installedVersion = req.query.version || '0.0.0'
    const update = await platformRelease(platform)
    if (!update) return res.status(404).send({ error: 'No verified release for this platform.' })
    const version = update.version
    const file = update.file
    const updateAvailable = Boolean(file) && compareVersions(version, installedVersion) > 0

    return res.send({
        app: 'hanasand-desktop',
        platform,
        installed_version: installedVersion,
        latest_version: version,
        update_available: updateAvailable,
        channel: update.channel,
        released_at: update.releasedAt,
        notes: update.notes,
        download_url: file
            ? `${publicBaseURL()}/app/download/${encodeURIComponent(path.basename(file.absolute))}`
            : `${publicBaseURL()}/app/download?platform=${encodeURIComponent(platform)}`,
        ...('signature' in update && update.signature && file ? {
            signature_url: `${publicBaseURL()}/app/download/${encodeURIComponent(path.basename(file.absolute))}.sig`,
        } : {}),
        package_size: file?.size || null,
        sha256: file?.sha256 || null,
    })
}

export async function getAppUpdateHistory(req: FastifyRequest<{ Querystring: AppDownloadQuery }>, res: FastifyReply) {
    res.header('Cache-Control', 'public, max-age=300')
    const directory = updateDirectory()
    const names = await readdir(directory).catch(() => [])
    const platform = normalizePlatform(req.query?.platform)
    const mac = platform === 'macos' || platform === 'darwin'
    if (!mac && platform !== 'linux' && platform !== 'windows' && platform !== 'flutter-macos') {
        return res.status(404).send({ error: 'Unknown platform.' })
    }
    const platformManifest = new RegExp('^manifest-' + platform + '(?:-[0-9]+[.][0-9]+[.][0-9]+)?[.]json$')
    const manifestNames = mac ? names.filter(name => /^manifest(?:-\d+(?:\.\d+){1,2})?\.json$/.test(name)) : names.filter(name => platformManifest.test(name))
    const releases = await Promise.all(manifestNames.map(async name => {
        try {
            const value = JSON.parse(await readFile(path.join(directory, name), 'utf8')) as {
                version?: string
                notes?: string
                released_at?: string
                releasedAt?: string
            }
            if (!value.version || !/^\d+(?:\.\d+){1,2}$/.test(value.version) || !value.notes?.trim()) return null
            return {
                version: value.version,
                released_at: value.released_at || value.releasedAt || '',
                notes: value.notes.trim(),
            }
        } catch {
            return null
        }
    }))

    const byVersion = new Map<string, NonNullable<typeof releases[number]>>()
    for (const release of releases) {
        if (release) byVersion.set(release.version, release)
    }

    if (!mac) {
        return res.send([...byVersion.values()].sort((a, b) => compareVersions(b.version, a.version)))
    }

    try {
        const seed = JSON.parse(await readFile(path.join(directory, 'history-seed.json'), 'utf8')) as Array<{
            version?: string
            released_at?: string
            notes?: string
        }>
        for (const release of seed) {
            if (release.version && release.notes?.trim()) {
                const manifestRelease = byVersion.get(release.version)
                const seedDate = release.released_at || ''
                const manifestDate = manifestRelease?.released_at || ''
                byVersion.set(release.version, {
                    version: release.version,
                    released_at: seedDate.length > 10 ? seedDate : manifestDate || seedDate,
                    notes: release.notes.trim(),
                })
            }
        }
    } catch {
        // The versioned manifests remain the source of truth when no seed exists.
    }

    for (const name of names) {
        const match = /^Hanasand-(\d+(?:\.\d+){1,2})-macos\.zip$/.exec(name)
        if (match && !byVersion.has(match[1])) {
            byVersion.set(match[1], {
                version: match[1],
                released_at: '',
                notes: 'Patch notes aren\'t available for this version.',
            })
        }
    }
    return res.send([...byVersion.values()].sort((a, b) => compareVersions(b.version, a.version)))
}

export async function getTauriAppUpdate(req: FastifyRequest<{ Params: TauriUpdateParams }>, res: FastifyReply) {
    res.header('Cache-Control', 'no-store')
    const target = req.params.target || 'darwin-aarch64'
    if (!/^darwin(?:-|$)/.test(target)) return res.status(204).send()
    const installedVersion = req.params.version || '0.0.0'
    const update = await configuredUpdate()
    const version = update.version
    const file = update.file

    if (!file || compareVersions(version, installedVersion) <= 0) {
        return res.status(204).send()
    }

    const artifactName = path.basename(file.absolute)
    const platformManifest = update.tauriManifest?.platforms?.[target] || firstTauriPlatform(update.tauriManifest)
    return res.send({
        version,
        notes: update.notes,
        pub_date: update.releasedAt,
        platforms: {
            [target]: {
                signature: process.env.HANASAND_APP_UPDATE_SIGNATURE || platformManifest?.signature || '',
                url: `${publicBaseURL()}/app/download/${encodeURIComponent(artifactName)}`,
            },
        },
    })
}

export async function downloadAppUpdate(req: FastifyRequest<{ Querystring: AppDownloadQuery }>, res: FastifyReply) {
    const platform = normalizePlatform(req.query.platform)
    return sendAppUpdatePackage(res, platform)
}

export async function downloadNamedAppUpdate(req: FastifyRequest<{ Params: TauriDownloadParams }>, res: FastifyReply) {
    return sendNamedAppUpdatePackage(res, req.params.name)
}

async function sendAppUpdatePackage(res: FastifyReply, platform: string) {
    const update = await platformRelease(platform)
    if (!update?.file) return res.status(404).send({ error: 'No verified release for this platform.' })
    const file = update.file
    const filename = path.basename(file.absolute)
    res.header('Content-Type', 'application/octet-stream')
    res.header('Cache-Control', 'no-store')
    res.header('Content-Length', String(file.size))
    res.header('Content-Disposition', `attachment; filename="${filename}"`)
    res.header('X-Hanasand-App-Platform', platform)
    res.header('X-Hanasand-App-Version', update.version)
    res.header('X-Hanasand-App-Sha256', file.sha256)

    return res.send(createReadStream(file.absolute))
}

async function sendNamedAppUpdatePackage(res: FastifyReply, name: string) {
    const safeName = path.basename(name || '')
    if (!safeName || safeName !== name) {
        return res.status(400).send({ error: 'Invalid app update package name.' })
    }

    if (safeName.endsWith('.sig') && packagePlatform(safeName.slice(0, -4)) === 'linux') {
        const release = await platformRelease('linux')
        if (!release || !('signature' in release) || !release.signature) {
            return res.status(404).send({ error: 'No verified Linux signature.' })
        }
        return res.header('Cache-Control', 'no-store').type('application/octet-stream').send(release.signature)
    }
    const platform = packagePlatform(safeName)
    if (platform) return sendAppUpdatePackage(res, platform)
    if (!/\.(?:dmg|pkg|zip)$/i.test(safeName)) return res.status(404).send({ error: 'App update package was not found.' })
    const file = await fileMetadata(path.resolve(updateDirectory(), safeName)).catch(() => null)
    if (!file) {
        return res.status(404).send({ error: 'App update package was not found.' })
    }

    const update = await configuredUpdate()
    res.header('Content-Type', 'application/octet-stream')
    res.header('Cache-Control', 'no-store')
    res.header('Content-Length', String(file.size))
    res.header('Content-Disposition', `attachment; filename="${safeName}"`)
    res.header('X-Hanasand-App-Platform', 'macos')
    res.header('X-Hanasand-App-Version', update.version)
    res.header('X-Hanasand-App-Sha256', file.sha256)

    return res.send(createReadStream(file.absolute))
}
