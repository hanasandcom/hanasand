import { useEffect, useState } from 'react'
import { backendJsonRequest } from '@/utils/auth/backendJsonRequest'
import { fetchAutomations, type AgentAutomation } from '@/utils/automations/client'
import { matchingCheck, publicCheck, type Operation } from './operations'

type Rule = { name: string, enabled: boolean, checked_at: string | null, note: string }
type Policies = {
    permissions: { id: string, organization: string | null, editable: boolean }[]
    active: number
    recovery: { deployment: string, vm: string, enabled: boolean, outcome: string, expires: string, last_check: string | null,
        restarts: number, failures: number }[]
    scaling: (Rule & { minimum: number, maximum: number })[]
    backup: (Rule & { last_success: string | null })[]
}
type Releases = {
    rollbacks?: { id: string, deployment: string, vm: string, service: string, state: string, expires: string, updated_at: string }[]
    releases: { id: string, vm_name: string, service_name: string, live: boolean, revision: string,
        environment: string, status: string, branch: string }[]
    watches: { id: string, vm: string, repo: string, branch: string, state: string, pending?: string }[]
}
type Previews = { previews: { id: string, vm: string, repo: string, branch: string, state: string, checked_at: string }[] }
export type ConsoleData = { policies?: Policies, monitors?: AgentAutomation[], releases?: Releases, previews?: Previews }

export function useServiceData() {
    const [data, setData] = useState<ConsoleData>()
    const [version, setVersion] = useState(0)
    useEffect(() => {
        let active = true
        const controller = new AbortController()
        function get<T>(path: string) {
            return backendJsonRequest<T>(path, {
                cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
                errorMessage: 'Unable to load settings.',
            }).catch(() => undefined)
        }
        const monitors = fetchAutomations('personal').then(result => result.automations).catch(() => undefined)
        Promise.all([get<Policies>('/service-console'), monitors, get<Releases>('/ai/release-controls'),
            get<Previews>('/ai/git-deployments')]).then(([policies, monitors, releases, previews]) => {
            if (active) setData({ policies, monitors, releases, previews })
        })
        return () => { active = false; controller.abort() }
    }, [version])
    return { data, reload: () => { setData(undefined); setVersion(v => v + 1) } }
}

export function monitorFor(target: Operation, monitors: AgentAutomation[] = []) {
    const specific = monitors.filter(check => check.prompt === 'Check availability for ' + target.serviceName + ' on '
        + target.vmName + '.' && !!matchingCheck([check], publicCheck(check.targetUrl)))
    return matchingCheck(monitors, target.endpoint) || (specific.length === 1 ? specific[0] : undefined)
}

export const stamp = (at?: string | null) => at ? new Date(at).toLocaleString() : 'No reading yet'
