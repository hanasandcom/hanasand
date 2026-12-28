import { useWorkspace } from '@/components/organizations/workspaceProvider'
import { useEffect } from 'react'
import { runNetworkTool } from './networkToolActions'
import { runWorkspaceTool } from './workspaceToolActions'
import postVM from '@/utils/vms/fetch/postVM'
import type { WorkbenchState } from './useWorkbenchState'
import { runInfrastructureTool } from './infrastructureTools'
import { runCoreMemoryTool } from './coreMemoryTools'

export function useAssistantToolRunner(
    state: WorkbenchState,
    scaffoldStarter: (template: 'nextjs_docker', projectName?: string | null, targetShareId?: string | null, projectFiles?: Array<{ path: string, content: string }>) => Promise<{ files: Array<{ path: string, content: string }> } | void>,
    runTerminalCommand: (shareId: string, command: string, timeoutMs?: number) => Promise<{ ok: boolean, output: string }>
) {
    const { organizationId } = useWorkspace()
    const { runToolCallRef, hydrateShareRef, setShareContents, setStatusNotice, isAuthenticated } = state
    useEffect(() => {
        runToolCallRef.current = async (conversation, toolCall, onProgress) => {
            const memoryResult = await runCoreMemoryTool(toolCall)
            if (memoryResult) return memoryResult
            const infrastructureResult = await runInfrastructureTool(toolCall, conversation.id, onProgress, isAuthenticated)
            if (infrastructureResult) return infrastructureResult
            const networkResult = await runNetworkTool(toolCall, conversation.id, onProgress)
            if (networkResult) return networkResult
            const workspaceResult = await runWorkspaceTool(conversation, toolCall, {
                hydrateShare: (shareId) => hydrateShareRef.current(shareId),
                setShareContents,
                scaffoldStarter,
                runTerminalCommand,
                createVm: request => postVM({ ...request, organization_id: organizationId || null }),
                progress: (stage, vm) => onProgress?.({ stage, vm }),
                setStatusNotice,
            })
            return workspaceResult || { ok: false, message: `Tool failed: unsupported action ${toolCall.action}.` }
        }
    }, [organizationId,
        hydrateShareRef, isAuthenticated, runToolCallRef, scaffoldStarter, setShareContents, runTerminalCommand, setStatusNotice])
}
