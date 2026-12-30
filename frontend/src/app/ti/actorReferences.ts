export type ActorReference = { name: string; author: string; year: string; url?: string }
export function citationNames(description: string) {
    const citationPattern = new RegExp('\\(Citation:\\s*([^)]+)\\)', 'g')
    const citations: string[] = []
    description.replace(citationPattern, (_match, rawName: string) => {
        const name = rawName.trim()
        if (!name) return _match
        const existing = citations.indexOf(name)
        if (existing < 0) citations.push(name)
        return _match
    })
    return citations
}
