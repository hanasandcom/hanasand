export default function AccountDate({ value, empty = 'Unknown' }: { value?: string | null, empty?: string }) {
    if (!value || !Number.isFinite(new Date(value).getTime())) return <span>{empty}</span>
    const date = new Date(value).toLocaleDateString('en-GB', {
        day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'UTC',
    }).replaceAll('/', '.')
    return <time dateTime={value} title={new Date(value).toUTCString()}>{date}</time>
}
