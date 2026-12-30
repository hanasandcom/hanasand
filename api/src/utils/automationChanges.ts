import { createHash } from 'node:crypto'

// The API runs under Bun. Keep its HTML parser type local to this module.
declare const HTMLRewriter: new () => {
    on(selector: string, handlers: { element(element: {getAttribute(name: string): string | null}): void }): unknown
    transform(body: string): string
}

const digest = (value: string) => createHash('sha256').update(value).digest('hex')
const keys = ['Destination', 'Scripts', 'Resource hosts', 'Page source'] as const
type Snapshot = Record<typeof keys[number], string>

export function isPageSnapshot(value: unknown): value is Snapshot {
    if (!value || typeof value !== 'object') return false
    return keys.every(key=>typeof Reflect.get(value,key)==='string' && /^[a-f0-9]{64}$/.test(Reflect.get(value,key)))
}

// Only fingerprints reach history. Source, query strings and inline code are untrusted.
export function pageSnapshot(finalUrl: string, body: string): Snapshot {
    const destination = new URL(finalUrl)
    const scripts = new Set<string>()
    const hosts = new Set<string>()
    const parser = new HTMLRewriter()
    for (const tag of ['script','iframe','img','link','source','video','audio']) {
        const attribute = tag === 'link' ? 'href' : 'src'
        parser.on(tag+'['+attribute+']', {
            element(element) {
                const value = element.getAttribute(attribute)
                if (!value) return
                try {
                    const url = new URL(value,destination)
                    if (!['http:', 'https:'].includes(url.protocol)) return
                    hosts.add(url.hostname)
                    if (tag === 'script') scripts.add(url.origin+url.pathname)
                } catch { /* Ignore malformed references. */ }
            },
        })
    }
    parser.transform(body)
    return {
        Destination: digest(destination.origin+destination.pathname),
        Scripts: digest([...scripts].sort().join('\n')),
        'Resource hosts': digest([...hosts].sort().join('\n')),
        'Page source': digest(body),
    }
}

export function compareSnapshots(target: string, snapshot: Snapshot, prior: unknown) {
    const label = 'Page fingerprint '+digest(target)
    const previous = Array.isArray(prior) ? prior.find(item=>item?.label===label)?.text : undefined
    const hashes = typeof previous === 'string' ? previous.split(' ') : []
    const baseline = hashes.length === keys.length && hashes.every(value=>/^[a-f0-9]{64}$/.test(value))
    const changed = baseline ? keys.filter((key,index)=>snapshot[key]!==hashes[index]) : []
    const message = !baseline ? 'Baseline saved' : changed.length ? 'Changed · '+changed.join(', ') : 'No changes'
    return {
        message, warning: changed.length>0,
        artifacts: [{type:'log', label, text:keys.map(key=>snapshot[key]).join(' ')}],
    }
}
