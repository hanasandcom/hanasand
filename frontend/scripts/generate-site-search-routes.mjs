import { mkdir, readdir, readFile, rm, rmdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { assertGeneratedOutputLineCap } from './generatedOutputLineCap.mjs'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const frontendDir = path.resolve(scriptDir, '..')
const appDir = path.join(frontendDir, 'src/app')
const outputPath = path.join(frontendDir, 'src/utils/routes/generatedSearchRoutes.ts')
const chunksDir = path.join(frontendDir, 'src/utils/routes/generatedSearchRoutes')
const generatedMarker = '// Generated from static App Router page files by scripts/generate-site-search-routes.mjs.'
const appRoutes = JSON.parse(await readFile(path.join(frontendDir, 'src/utils/routes/appRoutes.json'), 'utf8'))

async function pageRoutes(directory, segments = []) {
    const entries = await readdir(directory, { withFileTypes: true })
    const routes = []

    if (
        entries.some((entry) => entry.isFile() && /^page\.(tsx|jsx|ts|js)$/.test(entry.name)) &&
    !segments.some((segment) => segment.startsWith('[') && segment.endsWith(']'))
    ) {
        routes.push('/' + segments.join('/'))
    }

    for (const entry of entries) {
        if (!entry.isDirectory() || entry.name.startsWith('_') || entry.name.startsWith('@')) continue
        const nextSegments = entry.name.startsWith('(') && entry.name.endsWith(')') ? segments : [...segments, entry.name]
        routes.push(...await pageRoutes(path.join(directory, entry.name), nextSegments))
    }

    return routes
}

function labelFor(route) {
    if (route === '/') return 'Home'
    return route.split('/').filter(Boolean).map((segment) =>
        segment
            .replace(/[-_]/g, ' ')
            .replace(/\b[a-z]/g, (character) => character.toUpperCase())
    ).join(' · ')
}

function quote(value) {
    const apostrophe = String.fromCharCode(39)
    const escaped = JSON.stringify(value).slice(1, -1)
        .replaceAll('\\"', '"')
        .replaceAll(apostrophe, '\\' + apostrophe)
        .replaceAll('\u2028', '\\u2028')
        .replaceAll('\u2029', '\\u2029')
    return apostrophe + escaped + apostrophe
}

const nonSearchableRoutes = new Set([
    '/prompt',
    '/dashboard/system/ssh-keys',
    '/dashboard/projects',
    '/dashboard/shares',
    '/sandbox/report',
    '/sandbox/embed',
    '/game/shop/order',
])
const profilePagePath = appRoutes.find(([, canonical]) => canonical === '/ti/profiles')?.[0]
const watchlistsPagePath = appRoutes.find(([legacy]) => legacy === '/dashboard/findings/watchlists')?.[0]
const routes = [
    ...new Set(
        (await pageRoutes(appDir))
            .filter((route) => !nonSearchableRoutes.has(route))
            .map((route) =>
                route === profilePagePath
                    ? '/ti/profiles'
                    : route === watchlistsPagePath
                        ? '/watchlists'
                        : route === '/dashboard/repositories'
                            ? '/repositories'
                            : route
            ),
    ),
].sort((a, b) => a.localeCompare(b))
const items = routes.map((href) =>
    [
        '    {',
        `        id: ${quote(`route:${href}`)},`,
        `        title: ${quote(labelFor(href))},`,
        `        detail: ${quote(href === '/' ? 'Overview and product entry point' : `Page · ${href}`)},`,
        `        href: ${quote(href)},`,
        '    },',
    ].join('\n')
)
const chunkFiles = await writeGeneratedChunks(items)
const content = [
    generatedMarker,
    ...chunkFiles.map((name, index) =>
        `import { routeChunk${String(index + 1).padStart(3, '0')} } from './generatedSearchRoutes/${name}'`
    ),
    'export const generatedSearchRoutes = [',
    ...chunkFiles.map((_, index) =>
        `    ...routeChunk${String(index + 1).padStart(3, '0')},`
    ),
    '] as const',
    '',
].join('\n')

assertGeneratedOutputLineCap(content, path.relative(frontendDir, outputPath))
await writeFile(outputPath, content)

async function removeGeneratedChunks() {
    let names
    try {
        names = await readdir(chunksDir)
    } catch (error) {
        if (error.code === 'ENOENT') return
        throw error
    }

    for (const name of names) {
        if (!/^routeChunk-\d{3}\.ts$/.test(name)) continue
        const chunkPath = path.join(chunksDir, name)
        const chunk = await readFile(chunkPath, 'utf8')
        if (chunk.startsWith(generatedMarker)) await rm(chunkPath)
    }

    if ((await readdir(chunksDir)).length === 0) await rmdir(chunksDir)
}

async function writeGeneratedChunks(items) {
    await removeGeneratedChunks()
    await mkdir(chunksDir, { recursive: true })
    const chunkSize = 20
    const names = []
    for (let start = 0; start < items.length; start += chunkSize) {
        const index = names.length + 1
        const name = `routeChunk-${String(index).padStart(3, '0')}.ts`
        const routeName = `routeChunk${String(index).padStart(3, '0')}`
        const chunk = `${generatedMarker}\nexport const ${routeName} = [\n${
            items.slice(start, start + chunkSize).join('\n')
        }\n] as const\n`
        assertGeneratedOutputLineCap(chunk, path.relative(frontendDir, name))
        await writeFile(path.join(chunksDir, name), chunk)
        names.push(name)
    }
    return names
}
