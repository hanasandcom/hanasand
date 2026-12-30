export function gitProvider(input: string) {
    const match = input.trim().match(/^https:\/\/(github\.com|gitlab\.com)\/([\w.-]+(?:\/[\w.-]+)+)\/?$/i)
    if (!match) return null
    const parts = match[2].split('/')
    if (parts.some(part => ['.', '..', '-', '.git'].includes(part))) return null
    if (match[1].toLowerCase() === 'github.com') return parts.length === 2 ? 'GitHub' : null
    return 'GitLab'
}
