import 'server-only'
import { readFile } from 'node:fs/promises'
import { resolve, sep } from 'node:path'

const publicRoot = resolve(process.cwd(), 'public')

export async function readStudioAssetJson<T>(assetPath: string): Promise<T> {
    if (!/^[a-z0-9/_-]+\.json$/i.test(assetPath)) {
        throw new Error('Invalid Studio asset catalog path.')
    }
    const filePath = resolve(publicRoot, assetPath)
    if (!filePath.startsWith(`${publicRoot}${sep}`)) {
        throw new Error('Studio asset catalog path escaped the public directory.')
    }
    return JSON.parse(await readFile(filePath, 'utf8')) as T
}
