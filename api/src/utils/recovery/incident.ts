const count = (n: unknown, limit: number) => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= limit ? n : null

// Only structured counters may cross the model boundary. Browser observations are advisory.
export function observations(input: unknown) {
    const data = input && typeof input === 'object' ? input as Record<string, unknown> : {}
    const sampled = count(data.sampled, 100)
    const severe = sampled === null ? null : count(data.severe, sampled)
    const afterLaunch = severe === null ? null : count(data.afterLaunch, severe)
    return {
        sampled, severe, afterLaunch, monitorFailures: count(data.monitorFailures, 100000),
        hours: data.hours === 6 || data.hours === 24 ? data.hours : 1,
    }
}

export function incidentMessages(input: unknown, signals: {
    launches: { status: string, at: Date }[]
    resources: { samples: number, peak_cpu: number | null, peak_ram: number | null, latest: Date | null }
    recovery: { failures: number, restarts: number, last_check: Date | null } | null
}) {
    const { samples, peak_cpu, peak_ram, latest } = signals.resources
    const recovery = signals.recovery
    return [
        { role: 'system' as const, content: 'Write a short incident report with Evidence, Hypothesis, Proposed fix and Verification. '
            + 'Use only these observations. Browser counters are sampled, service logs may span hosts, and temporal correlation '
            + 'does not establish causation. Null means unknown. Resource peaks are VM percentages. '
            + 'Mention missing evidence. If no fault is evident, say so. Suggest a reversible fix only if warranted, '
            + 'including an approval and rollback condition. Never claim to execute changes. Plain text without commands or links.' },
        { role: 'user' as const, content: JSON.stringify({
            capturedAt: new Date(), browser: observations(input),
            launches: signals.launches.map(({ status, at }) => ({
                status: ['blocked', 'failed', 'running', 'healthchecking', 'building'].includes(status) ? status : 'other', at,
            })),
            host: { samples, peak_cpu, peak_ram, latest },
            recovery: recovery && { failures: recovery.failures, restarts: recovery.restarts, lastCheck: recovery.last_check },
        }) },
    ]
}
