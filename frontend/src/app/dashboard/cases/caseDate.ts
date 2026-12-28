export function date(value?: string, empty = '—') {
    return value ? new Date(value).toLocaleString() : empty
}

const elapsed = new Intl.RelativeTimeFormat('en', { numeric: 'always' })

export function caseCardTime(value: string | undefined, now: number) {
    if (!value) return '—'
    const event = new Date(value)
    if (!Number.isFinite(event.getTime())) return '—'
    const minutes = Math.floor((now - event.getTime()) / 60_000)
    if (minutes < 0 || event.toDateString() !== new Date(now).toDateString()) return date(value)
    if (!minutes) return 'just now'
    return minutes < 60 ? elapsed.format(-minutes, 'minute') : elapsed.format(-Math.floor(minutes / 60), 'hour')
}
