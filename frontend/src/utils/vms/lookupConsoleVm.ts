import 'server-only'
import config from '@/config'
import serverDeviceProofHeaders from '@/utils/auth/serverDeviceProofHeaders'
import type { ApiSessionIdentity } from '@/utils/proxy/requireApiSession'

type Lookup = { status: 200, name: string } | { status: 401 | 404 | 503 }

export async function lookupConsoleVm(
    name: string,
    organizationId: string | undefined,
    source: { identity: ApiSessionIdentity } | { page: { id: string, token: string } },
): Promise<Lookup> {
    const credentials = 'identity' in source ? source.identity : source.page
    if (credentials.token.startsWith('hsk_')) return { status: 401 }
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,62}$/.test(name)) return { status: 404 }
    try {
        // The ticket request's DPoP proof is bound to its original URL. Only a session
        // validated by requireApiSession may supply an explicit server assertion.
        const proof = await serverDeviceProofHeaders('identity' in source ? source.identity : undefined)
        if (!Object.keys(proof).length) return { status: 503 }
        const response = await fetch(`${config.url.api}/vm/${encodeURIComponent(name)}?view=identity`, {
            headers: {
                ...proof, id: credentials.id, Authorization: `Bearer ${credentials.token}`,
                ...(organizationId ? { 'x-organization-id': organizationId } : {}),
            },
            cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(config.abortTimeout),
        })
        if (response.status === 401) return { status: 401 }
        if (response.status === 403 || response.status === 404) return { status: 404 }
        if (!response.ok) return { status: 503 }
        const rows = await response.json()
        if (!Array.isArray(rows)) return { status: 503 }
        const vm = rows[0]
        if (rows.length !== 1 || typeof vm?.name !== 'string' || vm.name.toLowerCase() !== name.toLowerCase()
            || (vm.organization_id ?? null) !== (organizationId ?? null)) return { status: 404 }
        return { status: 200, name: vm.name }
    } catch {
        return { status: 503 }
    }
}
