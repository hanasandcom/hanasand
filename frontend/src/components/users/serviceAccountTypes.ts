export type ServiceAccountEndpoint = { method: string, route: string, label: string }
export type ServiceAccountKey = { id: string, name: string, enabled: boolean, lastUsedAt: string | null, scopes: ServiceAccountEndpoint[] }
export type ServiceAccount = {
    id: string
    name: string
    description?: string
    active: boolean
    created_at: string | null
    deactivated_at?: string | null
    deletion_scheduled_at?: string | null
    keys: ServiceAccountKey[]
}

export function recentlyRevokedServiceAccounts(accounts: ServiceAccount[], now = Date.now()) {
    return accounts.filter(account => {
        if (account.active || !account.deactivated_at) return false
        const revokedAt = new Date(account.deactivated_at).getTime()
        return Number.isFinite(revokedAt) && now >= revokedAt && now - revokedAt < 24 * 60 * 60 * 1000
    })
}
