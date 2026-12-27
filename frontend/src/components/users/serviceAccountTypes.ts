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
