import { listTreePaths } from '@/components/share/workspaceTree'
import { buildFallbackTrust } from './workbenchPaneTrust'
import { WorkspaceRecentActivityPanel } from './workspaceRecentActivityPanel'
import { WorkspaceCollaborationPanel } from './workspaceCollaborationPanel'
import { WorkspaceReleasePanels } from './workspaceReleasePanels'
import { WorkspaceDeployPanel } from './workspaceDeployPanel'
import { WorkspaceRepositoryPanel } from './workspaceRepositoryPanel'
import { readWorkspaceMetadata, workspaceRepositoryId } from './workbench/workspaceMetadata'
import { nextTabIndex } from './workspaceMainTabs'
import type { WorkspacePaneProps } from './workspacePane'

type RepositorySection = 'repositories' | 'activity' | 'access' | 'launch'
const sections: Array<[RepositorySection, string]> = [
    ['repositories', 'Files'],
    ['activity', 'Activity'],
    ['access', 'Access'],
    ['launch', 'Deploy'],
]

export function WorkspaceRepositorySections({ props, repositorySection, onSectionChange }: {
    props: WorkspacePaneProps
    repositorySection: RepositorySection
    onSectionChange: (section: RepositorySection) => void
}) {
    const { activeConversation, importedRepos, initialShares, activeShareTree, selectedRepoFilePath,
        selectedShareFileContent, selectedShareContent, releases } = props
    const metadata = readWorkspaceMetadata(activeConversation)
    const activeRepoId = activeConversation ? workspaceRepositoryId(activeConversation) : null
    const activeRepo = activeRepoId ? importedRepos.find(repo => repo.id === activeRepoId) || null : null
    const focusedFilePath = selectedRepoFilePath || metadata.selectedFilePath
    const activeTreePaths = listTreePaths(activeShareTree)
    const selectedContent = selectedShareFileContent || selectedShareContent
    const trustRelease = releases.find(release => release.status === 'current') || releases[0] || null
    const trust = trustRelease?.trust || buildFallbackTrust(trustRelease)

    return <>
        <nav
            aria-label='Repository sections'
            role='tablist'
            className='grid shrink-0 grid-cols-4 gap-1 rounded-lg bg-ui-panel p-1 outline outline-ui-border'
        >
            {sections.map(([value, label], index) => <button
                key={value}
                id={`repository-tab-${value}`}
                type='button'
                role='tab'
                aria-selected={repositorySection === value}
                aria-controls='repository-panel-content'
                tabIndex={repositorySection === value ? 0 : -1}
                onClick={() => onSectionChange(value)}
                onKeyDown={event => {
                    const next = nextTabIndex(event.key, index, sections.length)
                    if (next !== index) {
                        event.preventDefault()
                        onSectionChange(sections[next][0])
                    }
                }}
                className={[
                    'min-w-0 rounded-md px-1 py-2 text-[11px] font-medium transition-colors',
                    repositorySection === value ? 'bg-ui-raised text-ui-text' : 'text-ui-muted hover:text-ui-text',
                ].join(' ')}
            >{label}</button>)}
        </nav>
        <div
            id='repository-panel-content'
            role='tabpanel'
            aria-labelledby={`repository-tab-${repositorySection}`}
            className='min-h-0 min-w-0 space-y-3'
        >
            {repositorySection === 'repositories' ? <WorkspaceRepositoryPanel
                importedRepos={importedRepos}
                initialShares={initialShares}
                activeConversation={activeConversation}
                activeRepoId={activeRepoId}
                syncingRepoId={props.syncingRepoId}
                selectedRepoFilePath={focusedFilePath}
                activeTreePaths={activeTreePaths}
                selectedContent={selectedContent}
                recentPaths={metadata.recentPaths}
                lastChangedPath={metadata.lastChangedPath}
                importInput={props.importInput}
                githubToken={props.githubToken}
                importError={props.importError}
                importPending={props.importPending}
                onAttachRepo={props.onAttachRepo}
                onAttachShare={props.onAttachShare}
                onImportInputChange={props.onImportInputChange}
                onGitHubTokenChange={props.onGitHubTokenChange}
                onImportRepo={props.onImportRepo}
                onCreateRepository={name => props.onScaffoldStarter('nextjs_docker', name)}
                onRevokeRepoCredential={props.onRevokeRepoCredential}
                onRefreshRepo={props.onRefreshRepo}
                onSelectRepoFile={props.onSelectRepoFile}
                onSelectShareFile={props.onSelectShareFile}
            /> : null}
            {repositorySection === 'activity' ? <WorkspaceRecentActivityPanel
                lastWorkspaceAction={metadata.lastWorkspaceAction}
                lastWorkspaceActionAt={metadata.lastWorkspaceActionAt}
                lastChangedPath={metadata.lastChangedPath}
                recentPaths={metadata.recentPaths}
            /> : null}
            {repositorySection === 'access' ? <WorkspaceCollaborationPanel key={activeConversation?.id}
                activeConversation={activeConversation}
                currentUserId={props.currentUserId}
                collaboratorPending={props.collaboratorPending}
                collaborationError={props.collaborationError}
                onInviteCollaborator={props.onInviteCollaborator}
                onRemoveCollaborator={props.onRemoveCollaborator}
            /> : null}
            {repositorySection === 'launch' ? <>
                <WorkspaceReleasePanels
                    trustRelease={trustRelease}
                    trust={trust}
                    launchReport={trust?.launchReport || []}
                    releases={releases}
                    rollbackPendingId={props.rollbackPendingId}
                    onRollbackRelease={props.onRollbackRelease}
                />
                <WorkspaceDeployPanel
                    availableVmTargets={props.availableVmTargets}
                    activeRepo={activeRepo}
                    activeConversation={activeConversation}
                    deployQuota={props.deployQuota}
                    deployPending={props.deployPending}
                    deployments={props.deployments}
                    onStartDeployment={props.onStartDeployment}
                />
            </> : null}
        </div>
    </>
}
