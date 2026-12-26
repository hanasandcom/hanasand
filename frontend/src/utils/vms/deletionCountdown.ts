export default function deletionCountdown(deadline: string | null | undefined, now: number) {
    const remaining = Date.parse(deadline || '') - now
    if (!Number.isFinite(remaining)) return 'Scheduled for deletion'
    if (remaining <= 0) return 'Deletion pending'
    if (remaining < 60000) return 'Will be deleted in under a minute'

    const minutes = remaining / 60000
    const [amount, unit] = minutes >= 1440 ? [minutes / 1440, 'day']
        : minutes >= 60 ? [minutes / 60, 'hour'] : [minutes, 'minute']
    const count = Math.round(amount)
    return `Will be deleted in ${count} ${unit}${count === 1 ? '' : 's'}`
}
