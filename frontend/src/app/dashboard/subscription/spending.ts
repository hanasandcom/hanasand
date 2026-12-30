type Spend = { recurring: number, pending: number, unknown: boolean }

export function limitPreview(value: string, spend?: Spend) {
    if (!/^\d+$/.test(value) || Number(value) > 999999) return ''
    const limit = Number(value)
    if (limit === 0) return 'This blocks new purchases. Existing subscriptions continue.'
    if (!spend || spend.unknown) return 'Available spending cannot be calculated until all prices are known.'
    const remaining = limit - spend.recurring - spend.pending
    if (remaining < 0)
        return 'Subscriptions and pending checkouts exceed this limit by ' + (-remaining) + ' kr. New purchases will be blocked.'
    return remaining + ' kr per month would remain for new purchases.'
}

export function billingPeriod(end?: string | null, cancelling = false) {
    const date = end && new Date(end)
    if (!date || !Number.isFinite(date.getTime())) return cancelling ? 'Cancels at period end' : ''
    return (cancelling ? 'Cancels on ' : 'Period ends ') + date.toLocaleDateString('en-GB', {
        day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
    }) + ' (UTC)'
}
