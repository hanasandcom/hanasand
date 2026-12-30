// Never serialize assertion details, response bodies, redirect targets or headers.
export function diagnose(error) {
    const cause = error?.cause ?? error
    const match = /^HTTP (\d{3}) at (https:\/\/(?:status\.)?hanasand\.com\/[a-z0-9/-]*)/i.exec(cause?.message ?? '')
    if (match) {
        const status = Number(match[1])
        return {
            status, endpoint: match[2],
            action: status === 502 ? 'Check gateway upstream connectivity and recent rollouts.'
                : status >= 500 ? 'Check application health and service logs.'
                    : 'Check route availability, rate limits and public access.',
        }
    }
    if (cause?.name === 'TimeoutError' || cause?.message === 'fetch failed') {
        return { action: 'Check DNS, TLS, connectivity and response latency.' }
    }
    return { action: 'Inspect the named journey and compare its handoffs with the last healthy release.' }
}

export default async function* reporter(events) {
    const checks = []
    for await (const { type, data } of events) {
        if (type !== 'test:pass' && type !== 'test:fail') continue
        const ok = type === 'test:pass' && !data.skip
        checks.push({
            journey: data.name, ok, ms: Math.round(data.details.duration_ms),
            ...(!ok && (data.skip ? { action: 'Enable HANASAND_PUBLIC_SMOKE=1.' } : diagnose(data.details.error))),
        })
    }
    const failed = checks.filter(check => !check.ok).length
    const ok = checks.length > 0 && failed === 0
    if (!ok) process.exitCode = 1
    yield JSON.stringify({ at: new Date().toISOString(), ok, failed, checks }) + '\n'
}
