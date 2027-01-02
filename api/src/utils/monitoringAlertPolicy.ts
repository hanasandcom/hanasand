type CheckOutcome = { issue_id?: string | null, status: string, warning: boolean | null, completed_at: Date | string | null }

// Newest first. Two healthy runs end an episode; one success must not hide
// alternating failures. Measure from completed failures, not request starts.
export function monitoringAlertReady(history: CheckOutcome[], kind: 'failure' | 'warning', automationId?: string, warningIssue?: string): boolean {
    const unhealthy = (check: CheckOutcome) => kind === 'failure'
        ? check.status === 'failed' : check.status === 'completed' && check.warning === true && (!warningIssue || check.issue_id === warningIssue)
    if (!history.length || !unhealthy(history[0])) return false
    // Inference capacity can fluctuate between minute checks. Page only on sustained failures.
    if (automationId === 'monitor-ai-inference' && kind === 'failure') {
        return history.length >= 3 && history.slice(0, 3).every(unhealthy)
    }
    const latest = new Date(history[0].completed_at ?? '').getTime()
    let healthy = 0
    for (const check of history.slice(1)) {
        if (unhealthy(check)) {
            healthy = 0
            const at = new Date(check.completed_at ?? '').getTime()
            if (latest - at >= 60_000) return true
        } else if (++healthy >= 2) break
    }
    return false
}
