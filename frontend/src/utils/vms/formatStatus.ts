export default function formatStatus(input: string) {
    if (!input) {
        return ''
    }

    if (input.toLowerCase() === 'frozen') return 'Paused'
    return `${input.slice(0, 1).toUpperCase()}${input.slice(1).toLowerCase()}`
}
