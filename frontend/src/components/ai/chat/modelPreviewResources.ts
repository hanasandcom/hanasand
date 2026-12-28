import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

export async function parseModelGlb(glb: ArrayBuffer, companionFiles: File[]) {
    const resources = companionResourceManager(companionFiles)
    try {
        const missingTextures = (glbJson(glb).images || [])
            .map(image => image.uri)
            .filter((uri): uri is string => typeof uri === 'string' && !/^(blob:|data:)/i.test(uri))
            .filter(uri => !resources.has(uri))
        const scene = (await new GLTFLoader(resources.manager).parseAsync(glb, '')).scene
        scene.userData.previewWarnings = missingTextures.map(textureWarning)
        return scene
    } finally {
        resources.dispose()
    }
}

function textureWarning(uri: string) {
    const name = resourceName(uri)
    return isExternalResource(uri)
        ? `External texture "${name}" was blocked; upload it with the model to preview it.`
        : `Texture "${name}" is missing from the uploaded files; the model is shown without it.`
}

function companionResourceManager(files: File[]) {
    const byName = new Map<string, string[]>()
    const urls = files.map(file => {
        const name = resourceName(file.name)
        const url = URL.createObjectURL(file)
        byName.set(name, [...(byName.get(name) || []), url])
        return url
    })
    const manager = new T.LoadingManager()
    manager.setURLModifier(url => {
        if (/^(blob:|data:)/i.test(url)) return url
        if (isExternalResource(url)) throw Error(`External model resource is not allowed: ${url}`)
        const matches = byName.get(resourceName(url)) || []
        if (matches.length === 1) return matches[0]
        if (matches.length > 1) throw Error(`More than one uploaded companion is named "${resourceName(url)}".`)
        throw Error(`Model resource "${resourceName(url)}" is missing from the uploaded files.`)
    })
    return {
        manager,
        has: (url: string) => !isExternalResource(url) && byName.get(resourceName(url))?.length === 1,
        dispose: () => urls.forEach(url => URL.revokeObjectURL(url)),
    }
}

function isExternalResource(url: string) {
    return /^(?:[a-z][a-z\d+.-]*:|\/\/|\/)/i.test(url)
}

function resourceName(url: string) {
    const path = url.split(/[?#]/, 1)[0].replace(/\\/g, '/')
    const name = path.slice(path.lastIndexOf('/') + 1)
    try { return decodeURIComponent(name) } catch { return name }
}

function glbJson(buffer: ArrayBuffer) {
    const view = new DataView(buffer)
    if (view.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67) return { images: [] as Array<{ uri?: unknown }> }
    const length = view.getUint32(12, true)
    if (view.getUint32(16, true) !== 0x4e4f534a || length > view.byteLength - 20) {
        return { images: [] as Array<{ uri?: unknown }> }
    }
    const json = new TextDecoder().decode(new Uint8Array(buffer, 20, length)).trim()
    return JSON.parse(json) as { images?: Array<{ uri?: unknown }> }
}
