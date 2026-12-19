import { RAW_LOG_RETENTION_JOB_ID, retainRawLogs, retainTrafficLogs } from './events/rawLogRetention.ts'
import { deliverCases, CASE_DELIVERY_JOB_ID } from './caseDelivery.ts'
import { maintainDeletedVms } from './vms/deletion.ts'
import collectVmMetrics, { VM_METRICS_JOB_ID } from './vms/collectMetrics.ts'
import { schedule } from 'node-cron'
import { provisionExistingMailAccounts } from './mail/accounts.ts'
import { mailConfig } from './mail/config.ts'
import ensureAlwaysRunningVms from './vms/ensureAlwaysRunning.ts'
import { runDueAutomations } from './automations.ts'
import { runTrackedBackgroundJob } from './backgroundJobRuntime.ts'
import run, { queryOnce } from '#db'
import { ORGANIZATION_RETENTION_JOB_ID, runOrganizationRetentionWorker } from './organizationPrivacy.ts'
import { persistHostUpdateStatus, readHostUpdateStatus, updateHosts } from './aptUpdates.ts'
import { RULE_STORAGE_ESTIMATE_JOB_ID, runRuleStorageEstimateWorker } from './events/ruleStorageEstimateWorker.ts'
import { getBackgroundJobRuntime } from './backgroundJobRuntime.ts'
import purgeDeletedAccounts, { ACCOUNT_DELETION_PURGE_JOB_ID } from './auth/purgeDeletedAccounts.ts'
import { maintainVmFailover, VM_FAILOVER_JOB_ID } from './vms/failover.ts'
import { monitorVmLifecycle, vmLifecycleMonitorIsConfigured, VM_LIFECYCLE_MONITOR_JOB_ID } from './vms/lifecycleMonitor.ts'
import { shouldRunLegacyLogProcessing } from './logs/logOutboxConfig.ts'

export const HOST_UPDATE_MONITOR_JOB_ID = 'api-host-update-monitor'

const apiMinuteCronRunners: Record<string, () => Promise<unknown> | unknown> = {
    [RAW_LOG_RETENTION_JOB_ID]: async() => ({ service: await retainRawLogs(), traffic: await retainTrafficLogs() }),
    'api-cron-health-monitor': async() => (await import('./systemCronMonitor.ts')).monitorSystemCronJobs(),
    [VM_METRICS_JOB_ID]: collectVmMetrics,
    [HOST_UPDATE_MONITOR_JOB_ID]: async() => {
        const results = await Promise.allSettled(updateHosts.map(async host => {
            const { status, runId } = await readHostUpdateStatus(host)
            if (!runId) throw new Error(`${host}: ${status.last_error || 'Host update status has not checked in yet.'}`)
            await persistHostUpdateStatus(status, runId, host)
            return status
        }))
        const failure = results.find(result => result.status === 'rejected')
        if (failure?.status === 'rejected') throw failure.reason
        return results
    },
    'api-vm-ensure-running': ensureAlwaysRunningVms,
    [CASE_DELIVERY_JOB_ID]: deliverCases,
    'api-vm-deletion': maintainDeletedVms,
    'api-agent-automations': runDueAutomations,
    'api-mail-account-provisioning': provisionExistingMailAccounts,
    [ORGANIZATION_RETENTION_JOB_ID]: async() => {
        const result = await runOrganizationRetentionWorker()
        if ('failed' in result && result.failed) throw new Error(result.error || `Organization retention run ${result.runId} failed and was queued for retry.`)
        return result
    },
    [RULE_STORAGE_ESTIMATE_JOB_ID]: runRuleStorageEstimateWorker,
    [ACCOUNT_DELETION_PURGE_JOB_ID]: purgeDeletedAccounts,
    [VM_FAILOVER_JOB_ID]: maintainVmFailover,
    [VM_LIFECYCLE_MONITOR_JOB_ID]: monitorVmLifecycle,
}

export function canRunApiCronJobNow(id: string) {
    return Boolean(apiMinuteCronRunners[id])
        && (![RAW_LOG_RETENTION_JOB_ID, RULE_STORAGE_ESTIMATE_JOB_ID].includes(id) || shouldRunLegacyLogProcessing())
        && (id !== 'api-mail-account-provisioning' || Boolean(mailConfig.adminPassword))
        && (id !== VM_LIFECYCLE_MONITOR_JOB_ID || vmLifecycleMonitorIsConfigured())
}

export function runApiCronJobNow(id: string, options: { force?: boolean } = {}) {
    if (!canRunApiCronJobNow(id)) {
        throw new Error('API cron job does not expose a safe manual runner.')
    }
    return runTrackedBackgroundJob(id, () => id === VM_LIFECYCLE_MONITOR_JOB_ID
        ? monitorVmLifecycle({ force: options.force })
        : apiMinuteCronRunners[id]())
}

export async function isApiCronJobPaused(id: string) {
    if (!canRunApiCronJobNow(id)) return false
    try {
        const result = await queryOnce('SELECT status FROM scheduled_job_controls WHERE id = $1', [id])
        return result.rows[0]?.status === 'paused'
    } catch (error) {
        if (error && typeof error === 'object' && 'code' in error && error.code === '42P01') return false
        if (isDatabaseUnavailable(error)) return false
        throw error
    }
}

export async function setApiCronJobPaused(id: string, paused: boolean) {
    if (!canRunApiCronJobNow(id)) {
        throw new Error('API cron job does not expose safe pause/resume controls.')
    }
    await run(`
        INSERT INTO scheduled_job_controls (id, status, updated_at)
        VALUES ($1, $2, NOW())
        ON CONFLICT (id)
        DO UPDATE SET status = EXCLUDED.status, updated_at = NOW()
    `, [id, paused ? 'paused' : 'enabled'])
}

async function runDueApiCronJob(id: string) {
    if (id === RULE_STORAGE_ESTIMATE_JOB_ID && getBackgroundJobRuntime(id).running) return undefined
    if (await isApiCronJobPaused(id)) return undefined
    return runApiCronJobNow(id)
}

function isDatabaseUnavailable(error: unknown) {
    const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : ''
    return ['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'ETIMEDOUT'].includes(code)
}

export default function cron() {
    if (process.env.VM_NGINX_POOL_SIZE) schedule('* * * * *', async () => {
        try { await (await import('./vms/nginxPool.ts')).replenishNginx() }
        catch (error) { console.error('Nginx reserve refresh failed', error instanceof Error ? error.message : 'Unknown error') }
    })
    schedule('* * * * *', async() => {
        try {
            const jobs = Object.keys(apiMinuteCronRunners)
                .filter(canRunApiCronJobNow)
                .map(runDueApiCronJob)
            await Promise.all(jobs)
        } catch (error) {
            const detail = error instanceof Error
                ? { name: error.name, message: error.message, code: 'code' in error ? String(error.code) : undefined }
                : { message: String(error) }
            console.error(JSON.stringify({ level: 'error', event: 'api_cron_dispatch_failed', error: detail }))
        }
    })
}
