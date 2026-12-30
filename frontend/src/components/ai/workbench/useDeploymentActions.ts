import { canDeploySource, bridgeRestriction, stagingNotice } from '@/utils/ai/deploymentSource'
import { workspaceRepositoryId } from './workspaceMetadata'
import { useCallback, useMemo } from 'react'
import { aiClientRequest } from '@/utils/ai/client'
import type { WorkbenchState } from './useWorkbenchState'

export function useDeploymentActions(state: WorkbenchState, activeConversation: AIConversation | null) {
    const { importedRepos, isAuthenticated, setStatusNotice, setDeployPending, setDeployments, setDeployQuota, deployments, releases } = state
    const startDeployment = useCallback(async ({ vmName, port, healthPath, accessPolicy, environment }: {
        vmName: string
        port: string
        healthPath: string
        accessPolicy: AIDeploymentAccessPolicy
        environment: AIDeploymentEnvironment
    }) => {
        if (!activeConversation) {
            setStatusNotice('Open a conversation before deploying.')
            return
        }
        if (!isAuthenticated) {
            setStatusNotice('Sign in to deploy.')
            return
        }
        const targetVmName = vmName.trim()
        if (!targetVmName) {
            setStatusNotice('Choose a target VM before deploying.')
            return
        }
        const source = importedRepos.find(repo=>repo.id===workspaceRepositoryId(activeConversation))
        if (!source || !canDeploySource(source)) {
            setStatusNotice(bridgeRestriction)
            return
        }
        const warning = environment==='staging' ? stagingNotice+' ' : ''
        if (!window.confirm(warning+'Deploy '+source.fullName+' from '+source.branch+' to '+targetVmName+' ('+environment+')?')) return
        setDeployPending(true)
        setStatusNotice('Starting deployment…')
        try {
            const response = await aiClientRequest('/ai/deployments', {
                method: 'POST',
                body: JSON.stringify({
                    conversationId: activeConversation.id,
                    expectedRepositoryId: source.id,
                    vmName: targetVmName,
                    port,
                    healthPath,
                    accessPolicy,
                    environment,
                }),
            })
            const payload = await response.json().catch(() => null) as {
                deployment?: AIDeployment
                quota?: AIDeployQuota
                error?: string
            } | null
            if (!response.ok && !payload?.deployment) {
                throw new Error(payload?.error || 'Unable to start deployment.')
            }
            if (payload?.deployment) {
                setDeployments((prev) => [payload.deployment!, ...prev.filter((deployment) => deployment.id !== payload.deployment!.id)])
                if (payload.quota) setDeployQuota(payload.quota)
                setStatusNotice(payload.deployment.status === 'running'
                    ? 'Launch healthcheck passed. Preview is reachable from the target.'
                    : payload.deployment.failureReason || 'Deployment requires a manual follow-up step.')
            }
        } catch (error) {
            setStatusNotice(error instanceof Error ? error.message : 'Unable to start deployment.')
        } finally {
            setDeployPending(false)
        }
    }, [activeConversation, importedRepos, isAuthenticated, setDeployPending, setDeployments, setDeployQuota, setStatusNotice])
    const activeDeployments = useMemo(() => activeConversation
        ? deployments.filter((deployment) => deployment.conversationId === activeConversation.id)
        : [], [activeConversation, deployments])
    const activeReleases = useMemo(() => activeConversation
        ? releases.filter((release) => release.conversationId === activeConversation.id)
        : [], [activeConversation, releases])

    return { startDeployment, activeDeployments, activeReleases }
}
