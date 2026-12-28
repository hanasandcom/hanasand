// Presentation only. Execution and persistence still receive the original stream.
export function streamingTool(text: string) {
    const tag = /<hanasand-tool>|<tool_call>/.exec(text)
        ?? /(?:^|\n)\s*(?=\{\s*"action"\s*:\s*"create_project")/.exec(text)
    if (!tag) {
        const tail = text.slice(text.lastIndexOf('<'))
        const partial = tail.startsWith('<') && ['<hanasand-tool>', '<tool_call>'].some(start => start.startsWith(tail))
        return { text: partial ? text.slice(0, -tail.length) : text }
    }
    const payload = text.slice(tag.index + tag[0].length)
    const action = /"action"\s*:\s*"([a-z_]+)"/.exec(payload)?.[1]
        ?? /"name"\s*:\s*"([a-z_]+)"/.exec(payload)?.[1]
    const project = action === 'create_project'
    const name = project ? /"projectName"\s*:\s*"([^"\\]{1,80})"/.exec(payload)?.[1] : undefined
    const files = project ? payload.match(/"path"\s*:\s*"/g)?.length : undefined
    const label = project ? 'Preparing project' : action ? 'Preparing ' + action.replaceAll('_', ' ') : 'Preparing tool'
    return {
        text: text.slice(0, tag.index).trimEnd(),
        activity: { label, name, files, project },
    }
}
