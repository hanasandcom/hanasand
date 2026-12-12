import { aiClientRequest } from '@/utils/ai/client'

export async function fetchVerifiedAccountContext() {
    try {
        const response = await aiClientRequest('/ai/context', { cache: 'no-store' })
        if (!response.ok) return null
        const value = await response.json() as {
            identity?: { id?: unknown, name?: unknown, username?: unknown }
            organizations?: Array<{ id?: unknown, name?: unknown, role?: unknown }>
        }
        if (typeof value.identity?.id !== 'string' || typeof value.identity.username !== 'string') return null
        return {
            identity: { id: value.identity.id, name: typeof value.identity.name === 'string' ? value.identity.name : null, username: value.identity.username },
            organizations: (value.organizations || []).filter((organization): organization is { id: string, name: string, role: string } => (
                typeof organization.id === 'string' && typeof organization.name === 'string' && typeof organization.role === 'string'
            )),
        }
    } catch {
        return null
    }
}
