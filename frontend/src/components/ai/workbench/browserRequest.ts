const sites = new Map([
    ['vg', 'www.vg.no'], ['nrk', 'www.nrk.no'], ['youtube', 'www.youtube.com'],
    ['google', 'www.google.com'], ['wikipedia', 'www.wikipedia.org'], ['github', 'github.com'],
])

export function browserRequest(prompt: string, repos: Pick<AIImportedRepo, 'name' | 'fullName'>[] = []) {
    const command = /^(?:(?:please|pls|can you|can u|could you) +)*(open|visit|go to|browse to|åpne|gå til) +(.+)$/i
    const match = command.exec(prompt.trim())
    if (!match) return null
    const target = match[2].trim().replace(/[.!]$/, '')
    const key = target.toLowerCase()
    if (repos.some(repo => [repo.name, repo.fullName].some(name => name.toLowerCase() === key))) return null
    const host = sites.get(key)
    if (host) return { url: 'https://' + host + '/', label: 'Opening ' + host + '…' }
    if (/^(?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:[/?#][^\s<>]*)?$/i.test(target)) {
        const url = /^https?:/i.test(target) ? target : 'https://' + target
        if (!URL.canParse(url)) return null
        return { url, label: 'Opening ' + new URL(url).hostname + '…' }
    }
    // Keep local actions, private identifiers and compound instructions out of public searches.
    const local = /\b(?:terminal|console|shell|vm|vms|project|repo|repository|sandbox|file|folder|chat|settings|dashboard|logs|browser)\b/i
    const sensitive = /\b(?:my|the|our|it|that|this|and|then|private|password|token|secret|localhost)\b/i
    const workspace = /\b(?:internal|intranet|admin|ssh|keys|credentials|cases|mail|profile|account|accounts|users|team)\b/i
    if (local.test(key) || sensitive.test(key) || workspace.test(key)) return null
    if (!/^\p{L}[\p{L}\p{N} '-]{0,64}$/u.test(target) || target.split(/ +/).length > 6) return null
    return { url: 'https://duckduckgo.com/?q=' + encodeURIComponent(target), label: 'Searching the web for ' + target + '…' }
}
