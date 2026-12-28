import { listUnifiedScheduledJobs } from './systemCron.ts'
import { recordServiceCheckCase } from './status/serviceCheckCase.ts'

export async function monitorSystemCronJobs(list = listUnifiedScheduledJobs, record = recordServiceCheckCase) {
    // Await real observations; the fast registry snapshot cannot prove recovery.
    const jobs = await list()
    const checkedAt = new Date().toISOString()
    // Failed reads tell us nothing about the workers. Keep their last known state
    // until a fresh observation, and report a shared outage once per monitor tick.
    const ti = jobs.filter(job => job.service === 'ti-scraper')
    const unavailable = ti.filter(job => job.status === 'blocked'
        && /^TI scraper (?:unreachable:|returned 50[234])/.test(job.lastError || ''))
    const shared = unavailable.length >= 2
    const availability = async () => {
        if (!ti.length || (!shared && unavailable.length)) return
        await record('scheduled-jobs', 'TI scraper monitoring endpoints', {
            checkId: 'ti-scraper-availability', status: shared ? 'down' : 'up', checkedAt, latencyMs: 0,
            message: shared
                ? `${unavailable.length} TI checks unavailable. ${unavailable[0].lastError} Jobs: ${unavailable.map(job => job.name).join(', ')}`
                : 'TI scraper monitoring endpoints responded.',
        })
    }
    const checks = jobs.map(async job => {
        if (shared && unavailable.includes(job)) return null
        if (job.id === 'api-cron-health-monitor' || !['blocked', 'failed', 'enabled', 'running', 'observable', 'paused'].includes(job.status)) return null
        const blocked = job.status === 'blocked' || job.status === 'failed'
        const error = job.lastError?.replace('Was there a typo in the url or port?', 'Could not connect to LXD.')
        const message = blocked
            ? `${job.name} ${job.status === 'failed' ? 'failed' : 'is blocked'}. ${error || 'The job cannot run.'} Job details: https://hanasand.com/automation/cron?scope=system.`
            : job.status === 'paused'
                ? `${job.name} is paused. No run is expected while it is paused.`
                : `${job.name} is no longer blocked. Current status: ${job.status}.`
        await record('scheduled-jobs', job.name, { checkId: job.id, status: blocked ? 'down' : 'up', checkedAt, latencyMs: 0, message })
        return { id: job.id, status: job.status }
    })
    checks.push(availability().then(() => null))
    const results = await Promise.allSettled(checks)
    const failures = results.flatMap((result, index) => result.status === 'rejected' ? [`${jobs[index]?.id ?? 'ti-scraper-availability'}: ${result.reason instanceof Error ? result.reason.message : 'Case monitoring failed.'}`] : [])
    if (failures.length) throw new Error(failures.join('\n'))
    return { checkedAt, jobs: results.flatMap(result => result.status === 'fulfilled' && result.value ? [result.value] : []) }
}
