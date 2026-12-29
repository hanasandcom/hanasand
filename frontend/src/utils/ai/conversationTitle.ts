export default function conversationTitle(title?: string | null) {
    const normalized = title?.trim()
    return !normalized || normalized === 'Review assistant' || normalized === 'New workspace review' || normalized === 'Workspace review' ? 'New chat' : normalized
}

const filler = new Set(('please pls can could would will you help me i need want like to a an the my our your this that these those ' +
    'is are was were what which how do does did of for and or in with from on about some it its give show find get tell ' +
    'make create start open explain provide write using use attached following both').split(' '))

// Extract a topic synchronously so the draft and its first persisted version share a name.
export function promptTitle(prompt: string, filename?: string) {
    const input = (prompt.trim() || filename || 'Attachment').slice(0, 2048)
    const words = input.replace(/https?:\/\/(?:www\.)?([^/\s?#]+)\S*/gi, '$1')
        .match(/[\p{L}\p{N}]+(?:[.’'_-][\p{L}\p{N}]+)*[+#]*/gu) || []
    const topic = words.filter(word => !filler.has(word.toLowerCase()))
    const selected = (topic.length ? topic : words).slice(0, 4)
    while (selected.length > 1 && selected.join(' ').length > 40) selected.pop()
    const title = selected.join(' ') || Array.from(input).slice(0, 12).join('')
    const compact = Array.from(title).slice(0, 40).join('')
    return compact.replace(/^\p{Ll}/u, letter => /[A-Z]/.test(selected[0] || '') ? letter : letter.toUpperCase())
}
