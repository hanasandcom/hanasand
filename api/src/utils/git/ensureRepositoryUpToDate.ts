import { access } from 'fs/promises'
import { join } from 'path'
import git, { ensureRepo, invalidateArticleTimestamps, LOCAL_REPO_PATH } from './git.ts'

const refreshIntervalMs = 300000
let lastRefresh = 0
let refreshPromise: Promise<void> | null = null

export default async function ensureRepositoryUpToDate() {
    await ensureRepo()

    const now = Date.now()
    if (refreshPromise) {
        return refreshPromise
    }

    if (now - lastRefresh < refreshIntervalMs) {
        return
    }

    refreshPromise = refreshRepository().finally(() => {
        refreshPromise = null
    })

    return refreshPromise
}

async function refreshRepository() {
    if (!(await hasGitMetadata()) || !(await git('remote')).split('\n').includes('origin')) {
        lastRefresh = Date.now()
        return
    }

    const workingTreeStatus = await git('status --porcelain')
    if (workingTreeStatus.trim()) {
        lastRefresh = Date.now()
        return
    }

    try {
        await git('rev-parse --abbrev-ref --symbolic-full-name @{u}')
    } catch {
        console.info(JSON.stringify({ level: 'info', event: 'articles_repository_upstream_missing_set_to_main' }))
        await git('branch --set-upstream-to=origin/main main')
    }

    await git('pull --rebase', 60000)
    invalidateArticleTimestamps()
    lastRefresh = Date.now()
}

async function hasGitMetadata() {
    try {
        await access(join(LOCAL_REPO_PATH, '.git'))
        return true
    } catch {
        return false
    }
}
