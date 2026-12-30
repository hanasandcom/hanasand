export function billingMode(secret?: string, webhook?: string) {
    if (!webhook?.trim()) return 'unavailable'
    if (secret?.startsWith('sk_live_')) return 'live'
    if (secret?.startsWith('sk_test_')) return 'test'
    return 'unavailable'
}
