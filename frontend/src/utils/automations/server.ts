import 'server-only'
import { cookies } from 'next/headers'
import config from '@/config'
import type { AgentAutomation, AgentAutomationRun, MonitoringIssue } from './client'
import serverDeviceProofHeaders from '@/utils/auth/serverDeviceProofHeaders'

export type InitialAutomationData = {
    canManageSystem?: boolean
    systemJobCount?: number
    automations: AgentAutomation[]
    detail?: { automation: AgentAutomation, runs: AgentAutomationRun[], issues?: MonitoringIssue[], total: number, nextPage: number | null, uptime?: number | null }
    error?: string
}

export async function loadAutomations(selectedId?: string, scope?: 'personal'): Promise<InitialAutomationData> {
    const store = await cookies()
    const token = store.get('access_token')?.value
    const id = store.get('id')?.value
    if (!token || !id) return { automations: [], error: 'Sign in to view your automations.' }
    const headers: Record<string, string> = { ...await serverDeviceProofHeaders(), Authorization: `Bearer ${token}`, id }
    const impersonation = store.get('impersonation_token')?.value
    if (impersonation) headers['x-impersonation-token'] = impersonation
    async function request<T>(path: string): Promise<T> {
        const response = await fetch(`${config.url.api}/automations${path}`, { headers, cache: 'no-store', signal: AbortSignal.timeout(12000) })
        if (!response.ok) throw new Error('Unable to load automations. Please try again.')
        return response.json() as Promise<T>
    }
    try {
        const query = new URLSearchParams({ view: 'list' })
        if (scope) query.set('scope', scope)
        const { automations, canManageSystem } = await request<{ automations: AgentAutomation[], canManageSystem?: boolean }>(`?${query}`)
        let systemJobCount: number | undefined
        if (canManageSystem) {
            try {
                const inventory = await fetch(`${config.url.api}/system/cron`, { headers, cache: 'no-store', signal: AbortSignal.timeout(12000) })
                if (inventory.ok) systemJobCount = ((await inventory.json()) as { jobs?: unknown[] }).jobs?.length ?? 0
            } catch {
                // The personal jobs page remains available if the separate system inventory is offline.
            }
        }
        if (!automations.length) return { automations, canManageSystem, systemJobCount }
        try {
            const detail = await request<NonNullable<InitialAutomationData['detail']>>(`/${encodeURIComponent(automations.find(item => item.id === selectedId)?.id || automations[0].id)}`)
            const summary = {
                ...detail.automation,
                history: detail.runs.slice(0, 12).map(({ id, status, warning, startedAt }) => ({ id, status, warning, started_at: startedAt })),
                uptime: detail.uptime,
                caseNumbers: detail.issues?.map(issue => issue.caseNumber) || [],
            }
            return { automations: automations.map(item => item.id === summary.id ? summary : item), canManageSystem, systemJobCount, detail }
        } catch {
            return { automations, canManageSystem, systemJobCount, error: 'Unable to load recent checks. Please try again.' }
        }
    } catch {
        return { automations: [], error: 'Unable to load automations. Please try again.' }
    }
}
