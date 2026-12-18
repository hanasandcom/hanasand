import config from '@/config'
import { getCookie } from 'hanasand/cookies'

export type ProfileSshKey = {
    id: number
    name: string
    fingerprint: string
    keyType: string
    addedAt: string
    lastUsedAt: string | null
    lastUsedServer: string | null
    lastUsedIp: string | null
    lastUsedUserAgent: string | null
}

export type HostOverview = {
    id: 'inspur' | 'ovh'
    name: string
    address: string
    username: string
    status: 'online' | 'offline'
    hostname: string | null
    operatingSystem: string | null
}

export type HostAccessUser = { id: string, name: string, username: string, keyCount: number }

async function request(path: string, init: RequestInit = {}) {
    const token = typeof window !== 'undefined' ? getCookie('access_token') : null
    const id = typeof window !== 'undefined' ? getCookie('id') : null
    const headers = new Headers(init.headers)
    if (init.body) headers.set('Content-Type', 'application/json')
    if (token) headers.set('Authorization', `Bearer ${token}`)
    if (id) headers.set('id', id)
    const response = await fetch(`${config.url.api}${path}`, {
        ...init,
        cache: 'no-store',
        headers,
    })
    const body = await response.json().catch(() => null)
    return { response, body }
}

export async function createProfileSshKey(name: string, publicKey: string) {
    const { response, body } = await request('/user/self/ssh-keys', {
        method: 'POST',
        body: JSON.stringify({ name, publicKey }),
    })
    return { ok: response.ok, status: response.status, key: body?.key as ProfileSshKey | undefined, error: body?.error as string | undefined }
}

export async function removeProfileSshKey(id: number) {
    const { response, body } = await request(`/user/self/ssh-keys/${id}`, { method: 'DELETE' })
    return { ok: response.ok, error: body?.error as string | undefined }
}

export async function getHostOverview() {
    const { response, body } = await request('/host-overview')
    if (!response.ok) throw Object.assign(new Error(body?.error || 'Unable to load hosts.'), { status: response.status })
    return { hosts: body.hosts as HostOverview[], users: body.users as HostAccessUser[] }
}

export async function getPowerImpact(host: HostOverview['id']) {
    const { response, body } = await request('/host-overview/' + host)
    if (!response.ok || body?.host !== host || typeof body.displayName !== 'string' || !body.displayName
        || !Number.isSafeInteger(body.runningServiceCount) || body.runningServiceCount < 0
        || !Number.isSafeInteger(body.runningVmCount) || body.runningVmCount < 0
        || !Number.isSafeInteger(body.unverifiedVmCount) || body.unverifiedVmCount < 0) {
        throw new Error('Unable to verify current workloads. No action was sent.')
    }
    return {
        displayName: String(body.displayName),
        runningServiceCount: Number(body.runningServiceCount),
        runningVmCount: Number(body.runningVmCount),
        unverifiedVmCount: Number(body.unverifiedVmCount),
    }
}

export async function requestHostPower(host: HostOverview['id'], action: 'poweroff' | 'reboot',
    confirmation: string | undefined, impact: Awaited<ReturnType<typeof getPowerImpact>>) {
    const { runningVmCount, unverifiedVmCount, runningServiceCount } = impact
    if (unverifiedVmCount) throw new Error('Unable to verify all VMs. No action was sent.')
    const active = runningVmCount > 0 || runningServiceCount > 0
    if (active && confirmation !== impact.displayName) throw new Error('Confirm the host name before continuing.')
    const { response, body } = await request('/host-overview/' + host + '/power', {
        method: 'POST',
        body: JSON.stringify({
            action, runningVmCount, unverifiedVmCount, runningServiceCount,
            ...(active ? { confirmation, confirmedImpact: true } : {}),
        }),
    })
    if (response.status === 409) throw new Error('Workloads changed. Review the latest counts and confirm again.')
    if (response.status !== 202 || body?.status !== 'requested') throw new Error('Power request unconfirmed. Check host status.')
}
