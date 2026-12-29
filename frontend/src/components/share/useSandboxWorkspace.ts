import { useEffect, useState } from 'react'
import { useWorkspace } from '@/components/organizations/workspaceProvider'

export function useSandboxWorkspace(name: string) {
    const { loading, switching, organizationId, canSwitchOrganization, switchOrganization, organizations } = useWorkspace()
    const [resolved, setResolved] = useState('')
    useEffect(() => {
        if (loading || switching || resolved === name) return
        const controller = new AbortController()
        async function resolve() {
            try {
                const response = await fetch('/api/backend/vm/' + encodeURIComponent(name) + '?view=console-workspace', {
                    cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]),
                })
                if (!response.ok) return
                const result = await response.json()
                const target = result.organizationId === null ? '' : result.organizationId
                if (typeof target !== 'string' || target === organizationId || !canSwitchOrganization) return
                if (target && !organizations.some(org => org.id === target && org.lifecycleStatus === 'active')) return
                // A restored background tab must never switch every other tab back.
                if (document.visibilityState === 'hidden' && !controller.signal.aborted) {
                    await new Promise<void>(resume => {
                        document.addEventListener('visibilitychange', () => resume(), { once: true, signal: controller.signal })
                        controller.signal.addEventListener('abort', () => resume(), { once: true })
                    })
                }
                if (!controller.signal.aborted && document.visibilityState === 'visible') {
                    setResolved(name)
                    await switchOrganization(target)
                }
            } catch { /* Normal console preflight still checks access. */ }
            finally { if (!controller.signal.aborted) setResolved(name) }
        }
        void resolve()
        return () => controller.abort()
    }, [name, resolved, loading, switching, canSwitchOrganization, organizations, organizationId, switchOrganization])
    return { organizationId, pending: loading || switching || resolved !== name }
}
