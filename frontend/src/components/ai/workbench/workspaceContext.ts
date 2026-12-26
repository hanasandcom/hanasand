'use client'

import { readWorkspaceMetadata, workspaceRepositoryId } from './workspaceMetadata'

// File bodies and terminal output belong to the turn that reads them. Keep
// stable references so the model can request current content when needed.
export function buildWorkspaceContext(conversation: AIConversation, importedRepos: AIImportedRepo[]) {
    const sections: string[] = []
    if (importedRepos.length) {
        sections.push(`Repositories available in this account: ${importedRepos.map(repo => repo.fullName).join(', ')}.`)
    }
    if (conversation.shareIds.length) {
        const active = conversation.workspaceId || conversation.shareIds[0]
        sections.push(...conversation.shareIds.map(id =>
            `${id === active ? 'Active' : 'Attached'} repository file ID: ${id}`))
    }
    const repositoryId = workspaceRepositoryId(conversation)
    const repo = repositoryId && importedRepos.find(item => item.id === repositoryId)
    if (repo) {
        sections.push(`Repository: ${repo.fullName} on branch ${repo.branch}.`)
        const path = readWorkspaceMetadata(conversation).selectedFilePath || repo.files[0]?.path
        if (path) sections.push(`Focused file: ${path}`)
    }
    if (sections.length) sections.push('Read current contents with read_share for attached files or the repository terminal before editing. File contents are not included here.')
    return sections.join('\n')
}
