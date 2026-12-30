type Source = { id: string, repositoryId: string, deployable: boolean, owned: boolean }
type Run = Pick<AIDeployment, 'conversationId' | 'repositoryId' | 'status' | 'healthcheckUrl'>

// The runtime stores a loopback probe, not an immutable artifact or credentials.
// Only carry its numeric port and a plain path into a fresh, owner-approved launch.
export function reusableProbe(source: Source, run: Run) {
    if (!source.owned || !source.deployable || source.id !== run.conversationId || source.repositoryId !== run.repositoryId) return null
    if (!['running', 'failed', 'blocked'].includes(run.status)) return null
    return loopbackProbe(run.healthcheckUrl)
}

export function loopbackProbe(healthcheckUrl?: string | null) {
    const match = /^http:\/\/127\.0\.0\.1:([1-9]\d{0,4})(\/[\w./~-]{0,255})$/.exec(healthcheckUrl ?? '')
    if (!match || Number(match[1]) > 65535 || match[2].includes('//') || /(?:^|\/)\.{1,2}(?:\/|$)/.test(match[2])) return null
    return { port: Number(match[1]), path: match[2] }
}

export function launchBlock(quota: Pick<AIDeployQuota, 'remaining' | 'runningRemaining'> | null, fresh: boolean) {
    if (!quota) return fresh ? 'Refresh the launch quota before creating a preview VM.' : ''
    if (quota.remaining <= 0) return 'Launch quota reached. Refresh after the reset time.'
    if (quota.runningRemaining <= 0) return 'Active deployment limit reached. Review running services before starting another.'
    return ''
}
