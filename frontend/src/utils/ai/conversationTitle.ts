export default function conversationTitle(title?: string | null) {
    const normalized = title?.trim()
    return !normalized || normalized === 'Review assistant' || normalized === 'New workspace review' || normalized === 'Workspace review' ? 'New chat' : normalized
}

const filler = new Set(('please pls can could would will you help me i need want like to a an the my our your this that these those ' +
    'is are was were what which how do does did of for and or in with from on about some it its give show find get tell ' +
    'make create start open explain provide write using use attached following both their through into').split(' '))

// Extract a topic synchronously so the draft and its first persisted version share a name.
export function promptTitle(prompt: string, filename?: string) {
    const input = (prompt.trim() || filename || 'Attachment').slice(0, 2048)
    const words = input.replace(/https?:\/\/(?:www\.)?([^/\s?#]+)\S*/gi, '$1')
        .match(/[\p{L}\p{N}]+(?:[.’'_-][\p{L}\p{N}]+)*[+#]*/gu) || []
    const topic = words.filter(word => !filler.has(word.toLowerCase()))
    const compare = topic.findIndex(word => word.toLowerCase() === 'compare')
    if (compare >= 0 && topic.length > 1) {
        const subjects = topic.filter((word, index) => index !== compare && !/^(two|three|four|five|leading|recent|latest|today|\d+)$/i.test(word))
        if (subjects.length) {
            const labels = subjects.slice(0, 3).map(word => word.replace(/^(newspaper|headline|article|report|price|website)s$/i, '$1'))
            topic.splice(0, topic.length, ...labels, 'comparison')
        }
    }
    const selected = (topic.length ? topic : words).slice(0, 4)
    while (selected.length > 1 && selected.join(' ').length > 40) selected.pop()
    const title = selected.join(' ') || Array.from(input).slice(0, 12).join('')
    const compact = Array.from(title).slice(0, 40).join('')
    return compact.replace(/^\p{Ll}/u, letter => /[A-Z]/.test(selected[0] || '') ? letter : letter.toUpperCase())
}
