'use client'

import { useDock } from './browserDock'
import { useEffect, useState } from 'react'
import { WorkspaceBrowserPanel } from './workspaceBrowserPanel'
import { WorkspaceTerminalPanel } from './workspaceTerminalPanel'
import { WorkspaceMainTabs } from './workspaceMainTabs'
import { WorkspaceRepositorySections } from './workspaceRepositorySections'

export type WorkspacePaneProps = {
    browser?: import('./workbench/liveBrowser').LiveBrowser
    visible?: boolean
    activeConversation: AIConversation | null
    importedRepos: AIImportedRepo[]
    importInput: string
    githubToken: string
    importError: string | null
    importPending: boolean
    collaborationError: string | null
    initialShares: Share[]
    syncingRepoId: string | null
    activeShareTree: Tree | null
    selectedRepoFilePath: string | null
    selectedShareFileContent: string | null
    selectedShareContent: string | null
    deployments: AIDeployment[]
    releases: AIRelease[]
    deployQuota: AIDeployQuota | null
    availableVmTargets: AgentVmTarget[]
    deployPending: boolean
    collaboratorPending: boolean
    currentUserId: string | null
    rollbackPendingId: string | null
    isAuthenticated: boolean
    onClose: () => void
    onAttachRepo: (repoId: string) => void | Promise<void>
    onAttachShare: (shareId: string) => void | Promise<void>
    onImportInputChange: (value: string) => void
    onGitHubTokenChange: (value: string) => void
    onImportRepo: () => void | Promise<void>
    onRefreshRepo: (repoId: string) => void | Promise<void>
    onRevokeRepoCredential: (repoId: string) => void | Promise<void>
    onScaffoldStarter: (template: 'nextjs_docker', projectName?: string | null) => unknown | Promise<unknown>
    onStartDeployment: (input: {
        vmName: string
        port: string
        healthPath: string
        accessPolicy: AIDeploymentAccessPolicy
        environment: AIDeploymentEnvironment
    }) => void | Promise<void>
    onInviteCollaborator: (input: { userId: string, role: 'reviewer' | 'editor' }) => void | Promise<void>
    onRollbackRelease: (releaseId: string) => void | Promise<void>
    onRemoveCollaborator: (userId: string) => void | Promise<void>
    onSelectRepoFile: (path: string) => void | Promise<void>
    onSelectShareFile: (path: string) => void | Promise<void>
}

type MainSection = 'repositories' | 'browsers' | 'terminals'
type RepositorySection = 'repositories' | 'activity' | 'access' | 'launch'

export default function WorkspacePane(props: WorkspacePaneProps) {
    const [section, setSection] = useState<MainSection>('repositories')
    const dock=useDock()
    const autoTab=dock?.autoTab
    useEffect(()=>{ if(autoTab) setSection('browsers') },[autoTab])
    const [repositorySection, setRepositorySection] = useState<RepositorySection>('repositories')
    const { activeConversation, isAuthenticated, onClose } = props

    useEffect(() => {
        const latestTool = [...(activeConversation?.messages || [])]
            .reverse()
            .find((message) => message.role === 'tool' && message.metadata?.toolState === 'running')
        if (!latestTool) return
        if (latestTool.metadata?.tool === 'browser_task') setSection('browsers')
        if (isTerminalMessage(latestTool)) setSection('terminals')
    }, [activeConversation?.id, activeConversation?.messages])

    return (
        <aside
            aria-label='AI tools'
            className={[
                'flex h-fit max-h-[calc(100dvh-5rem)] min-h-0 w-full max-w-full min-w-0 flex-col gap-3',
                'overflow-hidden rounded-lg bg-ui-raised p-3 outline outline-ui-border lg:h-full lg:max-h-none',
            ].join(' ')}
        >
            {!dock?.full && <WorkspaceMainTabs section={section} onChange={setSection} onClose={onClose} />}
            <div
                id='ai-tools-panel-content'
                role='tabpanel'
                aria-labelledby={`ai-tools-tab-${section}`}
                className='min-h-0 min-w-0 flex-1 space-y-3 overflow-x-hidden overflow-y-auto overscroll-contain p-1'
            >
                {section === 'repositories' ? <WorkspaceRepositorySections
                    props={props}
                    repositorySection={repositorySection}
                    onSectionChange={setRepositorySection}
                /> : null}
                <div className='h-full' hidden={section !== 'browsers'}><WorkspaceBrowserPanel
                    key={String(isAuthenticated) + activeConversation?.id} conversationId={activeConversation?.id || 'workspace'}
                    visible={section === 'browsers' && Boolean(props.visible)} browser={props.browser}
                    isAuthenticated={isAuthenticated}
                /></div>
                {section === 'terminals' && props.visible && <WorkspaceTerminalPanel
                    key={[props.currentUserId, activeConversation?.id].join(':')} signedIn={isAuthenticated}
                    conversation={activeConversation} repos={props.importedRepos} shares={props.initialShares} />}
            </div>
        </aside>
    )
}

function isTerminalMessage(message: AIConversationMessage) {
    const metadata = message.metadata || {}
    const tool = typeof metadata.tool === 'string' ? metadata.tool : ''
    return tool.includes('terminal') || tool.includes('host') || tool.includes('vm')
        || metadata.targetType === 'host' || metadata.targetType === 'vm'
        || (metadata.agentTool === true && /(host|vm|terminal)/i.test(message.content))
        || (typeof metadata.agentToolName === 'string' && /host|vm|terminal/i.test(metadata.agentToolName))
}
