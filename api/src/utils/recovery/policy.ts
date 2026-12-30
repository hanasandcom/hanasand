export type Reading = { id: string, state: 'healthy' | 'unhealthy' | 'starting', streak: number, seconds: number, restarts: number }
export const containerId = /^[a-f0-9]{64}$/

export function parseReading(text: string): Reading {
    const row = JSON.parse(text)
    if (!row || typeof row.id !== 'string' || !containerId.test(row.id)
        || !['healthy', 'unhealthy', 'starting'].includes(row.state)
        || ![row.streak, row.seconds, row.restarts].every(n => Number.isSafeInteger(n) && n >= 0)) {
        throw Error('Unverified health reading')
    }
    return { id: row.id, state: row.state, streak: row.streak, seconds: row.seconds, restarts: row.restarts }
}

export function eligible(sample: Reading, bound: string, observations: number) {
    return sample.id === bound && sample.state === 'unhealthy' && sample.streak >= 3
        && sample.seconds >= 300 && observations >= 3
}

export function decision(text: string) {
    return text.trim() === 'RESTART' ? 'restart' : 'hold'
}

export function modelInput(sample: Reading, failures: number) {
    return [
        { role: 'system' as const, content: 'You supervise a single owner-authorized stateless service. '
            + 'Choose RESTART for persistent unhealthy checks on a stable container, or HOLD if there is a restart loop or uncertainty. '
            + 'Reply only RESTART or HOLD. No other action is permitted.' },
        { role: 'user' as const, content: JSON.stringify({ state: sample.state, uptimeSeconds: sample.seconds,
            dockerFailureStreak: sample.streak, observedFailures: failures, dockerRestartCount: sample.restarts }) },
    ]
}
