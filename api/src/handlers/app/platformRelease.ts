import { readFile } from 'node:fs/promises'
import { verifiedLinuxPackage } from './linuxSignature.ts'
import path from 'node:path'
import { configuredUpdate, fileMetadata, updateDirectory } from './updateFiles.ts'

const packages = new Map([
    ['linux', 'hanasand-desktop_amd64.deb'],
    ['windows', 'Hanasand-Desktop-x64.exe'],
    ['flutter-macos', 'Hanasand-Desktop-macos.zip'],
])

export function packagePlatform(name: string) {
    return [...packages].find(([, filename]) => filename === name)?.[0]
}

export async function platformRelease(platform: string) {
    if (platform === 'macos' || platform === 'darwin') return configuredUpdate()
    const filename = packages.get(platform)
    if (!filename) return null
    const directory = updateDirectory()
    try {
        const manifest = JSON.parse(await readFile(path.join(directory, `manifest-${platform}.json`), 'utf8'))
        if (manifest.package !== filename || typeof manifest.version !== 'string' || !/^\d+\.\d+\.\d+$/.test(manifest.version)
            || typeof manifest.released_at !== 'string' || !Number.isFinite(Date.parse(manifest.released_at))
            || typeof manifest.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(manifest.sha256)) return null
        const target = path.join(directory, filename)
        const { file, signature } = platform === 'linux'
            ? await verifiedLinuxPackage(target)
            : { file: await fileMetadata(target), signature: undefined }
        if (!file?.size || manifest.sha256 !== file.sha256) return null
        return {
            signature,
            version: manifest.version as string, file, channel: 'stable', releasedAt: manifest.released_at as string,
            notes: typeof manifest.notes === 'string' ? manifest.notes : '',
        }
    } catch {
        return null
    }
}
