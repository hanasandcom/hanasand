const DEFAULT_API_URL = 'http://127.0.0.1:8001'

let nextGenerator = 0

function generatorUrls() {
    const configured = process.env.ACESTEP_API_URLS || process.env.ACESTEP_API_URL || DEFAULT_API_URL
    return [...new Set(configured.split(',').map(url => url.trim().replace(/\/$/, '')).filter(Boolean))]
}

export function selectMusicGenerator() {
    const urls = generatorUrls()
    const index = nextGenerator++ % urls.length
    return { index, base: urls[index] }
}

export function musicGeneratorForTask(taskId: string) {
    const match = /^(?:(\d+)@)?([0-9a-f-]{20,80})$/i.exec(taskId)
    if (!match) return undefined
    const index = match[1] ? Number(match[1]) : 0
    const base = generatorUrls()[index]
    return base ? { index, base, id: match[2] } : undefined
}

export function routedMusicTaskId(index: number, taskId: string) {
    return index === 0 ? taskId : `${index}@${taskId}`
}

export function musicGenerators() {
    return generatorUrls().map((base, index) => ({ index, base }))
}
