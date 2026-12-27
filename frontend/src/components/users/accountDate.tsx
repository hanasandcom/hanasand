export default function AccountDate({ value, empty = 'Unknown', compact = false }: { value?: string | null, empty?: string, compact?: boolean }) {
    if (!value || !Number.isFinite(new Date(value).getTime())) return <span>{empty}</span>
    const date = new Date(value).toLocaleDateString('en-GB', compact
        ? { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'UTC' }
        : { timeZone: 'UTC' })
    const formatted = compact ? date.replaceAll('/', '.') : date
    return <time dateTime={value} title={new Date(value).toUTCString()}>{formatted}</time>
}
