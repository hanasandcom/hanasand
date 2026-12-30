type Source = Pick<AIImportedRepo, 'fullName' | 'sourceUrl' | 'sourcePath' | 'branch'>

// Match the stored provider, repository path and branch before sending credentials.
export function canDeploySource(repo: Source | null | undefined) {
    if (!repo || repo.sourcePath !== '' || !repo.branch || !/^[\w.-]+(?:\/[\w.-]+)*$/.test(repo.branch)) return false
    if (repo.branch.split('/').some(part=>part==='.' || part==='..' || part.startsWith('-'))) return false
    if (repo.fullName?.startsWith('gitlab.com/')) {
        const path = repo.fullName.slice('gitlab.com/'.length)
        if (!/^[\w.-]+(?:\/[\w.-]+)+$/.test(path) || /\.git$/i.test(path) ||
            path.split('/').some(part=>part==='.' || part==='..' || part==='-')) return false
        const root = 'https://' + repo.fullName
        return repo.sourceUrl===root || repo.sourceUrl===root+'.git' || repo.sourceUrl===root+'/tree/'+repo.branch
    }
    if (!/^[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+$/.test(repo.fullName) || /\/(?:\.|\.\.)$|\.git$/i.test(repo.fullName)) return false
    const root = 'https://github.com/'+repo.fullName
    return repo.sourceUrl===root || repo.sourceUrl===root+'.git' || repo.sourceUrl===root+'/tree/'+repo.branch
}

export const bridgeRestriction = 'VM deployments require a matching GitHub or GitLab repository root. Other sources remain available in the editor.'
export const stagingNotice = 'Use a dedicated staging VM. Launching can replace the service on the selected machine.'
