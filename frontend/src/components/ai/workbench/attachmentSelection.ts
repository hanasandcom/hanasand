// Restrict retrieval only when the question explicitly names its sources.
export function namedSources<T extends { name: string }>(files: T[], query: string) {
    if (!query) return files
    const text = query.toLowerCase()
    const matches = files.filter(({ name }) => {
        if (!name.includes('.')) return false
        const escaped = name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        return new RegExp('(?:^|[^\\p{L}\\p{N}_.-])' + escaped + '(?![\\p{L}\\p{N}_-]|\\.[\\p{L}\\p{N}])', 'u').test(text)
    })
    if (!matches.length) return files
    const rest = matches.reduce((s, item) => s.replaceAll(item.name.toLowerCase(), ''), text)
    if (/\b(?:all|other|rest|remaining|every|everything|both|previous|compare|also|except|another|each|either|files?|attachments?|documents?|archives?|audio|recordings?|images?|photos?|videos?|spreadsheets?|models?|pdf|zip)\b|\w+\.\w+/i.test(rest)) return files
    return matches
}

export function requestedPage(text: string, query: string) {
    if (/\b(?:compare|other|rest|through|pages|entire|whole|all|between)\b|\d\s*[-–,]\s*\d/i.test(query)) return
    const refs = [...query.matchAll(/\b(?:page\s+(\d+)|(first|last|final) page)\b/gi)]
    if (refs.length !== 1 || /\b(?:and|to|or)\s+\d+\b/i.test(query)) return
    const pages = text.split(/(?=^Page \d+ of \d+[:\n])/m)
    const index = refs[0][1] ? Number(refs[0][1]) - 1 : refs[0][2].toLowerCase() === 'first' ? 0 : pages.length - 1
    const page = pages[index]
    if (pages.length > 1 && page?.startsWith('Page ' + (index + 1) + ' of ')) return page
}
