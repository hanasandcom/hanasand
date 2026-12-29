export function appendShareOutput(previous: string[], content: string) {
    // The share runner replays its greeting and prompt on each socket open.
    const greeting = /^Connected to ([\w.-]+)\r?\n(\1:~\$ )$/.exec(content)
    if (!greeting) return [...previous, content]
    return previous.length ? previous : [greeting[2]]
}
