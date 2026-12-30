import { startDatabaseSchedules } from './utils/managedDatabases/schedules.ts'
import { startContinuous } from './utils/continuous/worker.ts'
import { startTrafficRetention } from './utils/applicationTraffic/store.ts'
import { startTelemetry } from './utils/telemetry/worker.ts'
import { startMobilePush } from './utils/mobilePush.ts'
import { startDomainChecks } from './routes/applicationDomains.ts'
import { startBackups } from './utils/vms/backupScheduler.ts'
import { startRecovery } from './utils/recovery/worker.ts'
import { startAutoscaling } from './utils/vms/autoscaling.ts'
import config from '#constants'
import { startContractSync } from './handlers/billingRemote.ts'
import { initializeTrafficSnapshots } from './handlers/traffic/legacyQuery.ts'
import { processLiveLogs, processStoredLogs } from '#utils/events/processLogs.ts'
import { processRuleReprocessJob } from '#utils/events/ruleReprocess.ts'
import { LIVE_LOG_PROCESSOR_JOB_ID, RULE_REPROCESSOR_JOB_ID, startLogProcessor, STORED_LOG_PROCESSOR_JOB_ID } from '#utils/events/processor.ts'
import { loadErrorSummary, initializeErrorSummaries } from './handlers/logs/errorSummary.ts'
import { startBackgroundAnalytics } from './utils/backgroundAnalytics.ts'
import { recoveryRequestAllowed, recoveryReadOnly } from './utils/recovery.ts'
import { queryOnce, closeDatabase, withEventDatabase, warmDatabasePools } from './utils/db.ts'
import Fastify from 'fastify'
import cron from './utils/cron.ts'
import ensureRepositoryUpToDate from '#utils/git/ensureRepositoryUpToDate.ts'
import ensureSchema from '#utils/db/ensureSchema.ts'
import ensureLogSearchIndexes from './utils/db/logSearchIndexes.ts'
import { loadCachedLogMetrics, startLogMetricsRefresh } from './handlers/logs/metrics.ts'
import { loadCachedMostActiveServices, startMostActiveServicesRefresh } from './handlers/logs/mostActive.ts'
import { startLogTuningSnapshotRefresh } from './handlers/logs/tuning.ts'
import { startIngestAccessCounterRefresh } from './utils/events/analyzeIngestAccess.ts'
import { startDropRateAlertRefresh } from './utils/events/dropRateAlert.ts'
import { startDatabaseOverviewRefresh, warmDatabaseOverview } from './utils/db/overview.ts'
import recordLog from '#utils/logs/recordLog.ts'
import { assertRemoteLogsConfiguration, shouldRunLogsServiceBackgroundTasks, shouldRunLegacyLogProcessing, startLogsServiceBackgroundTasks } from '#utils/logs/logOutbox.ts'
import { provisionExistingMailAccounts } from '#utils/mail/accounts.ts'
import { TRUSTED_API_PROXIES } from '#utils/http/publicBoundary.ts'
import { randomUUID } from 'node:crypto'
import { registerHttpSurface } from './registerHttpSurface.ts'

process.on('uncaughtException', error => {
    if (isBunWebSocketErrorEvent(error)) {
        void recordLog({
            level: 'warn',
            service: 'hanasand-api',
            message: 'Suppressed Bun WebSocket ErrorEvent so the API process stays alive.',
            metadata: { category: 'websocket_error_event', error: describeUnknownError(error) },
        }).catch(() => undefined)
        return
    }
    throw error
})

const fastify = Fastify({
    logger: true,
    disableRequestLogging: false,
    trustProxy: TRUSTED_API_PROXIES,
    genReqId: () => randomUUID(),
})
const port = Number(process.env.PORT) || 8081
const httpWorkerOnly = process.env.API_HTTP_ONLY === '1'
const preparing = process.env.API_PREPARE_RELEASE === '1'
const deploymentCandidateOnly = process.env.DEPLOYMENT_CANDIDATE_ONLY === '1'
const runLegacyLogProcessing = shouldRunLegacyLogProcessing()
fastify.addHook('onRequest', async (req, reply) => {
    if (!recoveryRequestAllowed(req.method, req.url.split('?')[0])) {
        return reply.code(503).header('Retry-After', '30').send({ code: 'recovery_read_only', error: 'Recovery mode: viewing existing cases, alerts and intelligence is available. Changes and new processing are temporarily paused.' })
    }
})
fastify.get('/health', async (_req, reply) => {
    reply.header('Cache-Control', 'no-store')
    reply.header('X-API-Release', process.env.HANASAND_RELEASE_COMMIT || 'unknown')
    try {
        await queryOnce('SELECT 1')
        return { ok: true, service: 'api', release: process.env.HANASAND_RELEASE_COMMIT || 'unknown' }
    } catch { return reply.code(503).send({ ok: false }) }
})
process.once('SIGTERM', async () => {
    const began = performance.now()
    const closing = fastify.close()
    fastify.server.closeIdleConnections?.()
    await closing
    const drained = performance.now()
    await closeDatabase()
    fastify.log.info({ httpMs: drained - began, dbMs: performance.now() - drained }, 'API worker drained')
    // Periodic timers must not keep a drained worker alive.
    process.exit(0)
})

fastify.decorate('cachedIPMetrics', { status: 200, data: Buffer.from(JSON.stringify([])) })
fastify.removeContentTypeParser('application/json')
fastify.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => {
    const text = Buffer.isBuffer(body) ? body.toString('utf8') : body
    if (!text.trim()) {
        done(null, {})
        return
    }

    try {
        done(null, JSON.parse(text))
    } catch (error) {
        done(error as Error, undefined)
    }
})
fastify.addContentTypeParser('application/octet-stream', { parseAs: 'string' }, (_req, body, done) => done(null, Buffer.isBuffer(body) ? body.toString('utf8') : body))

registerHttpSurface(fastify, { httpWorkerOnly })

process.on('unhandledRejection', reason => {
    void recordLog({
        level: 'fatal',
        message: reason instanceof Error ? reason.message : String(reason),
        metadata: { reason: reason instanceof Error ? { name: reason.name, message: reason.message, stack: reason.stack, code: (reason as Error & { code?: string }).code } : reason },
    }).catch(error => fastify.log.error(error, 'Failed to persist unhandled rejection log'))
})

async function start() {
    const began = performance.now()
    try {
        assertRemoteLogsConfiguration()
        // A cutover candidate must prepare the release schema before it can
        // serve traffic, while API_HTTP_ONLY keeps it from running duplicate
        // production workers beside the active API.
        if ((!httpWorkerOnly || deploymentCandidateOnly)) await ensureSchema()
        if (!httpWorkerOnly && runLegacyLogProcessing) await ensureLogSearchIndexes()
        if (!httpWorkerOnly && process.env.SKIP_MAIL_PROVISIONING !== '1') {
            await provisionExistingMailAccounts().catch(error => {
                if (isMailAdminConfigError(error)) {
                    fastify.log.debug('Mail account startup provisioning skipped because mail administration is not configured')
                    return
                }

                fastify.log.warn({ err: error }, 'Failed to provision mail accounts on startup')
            })
        }
        if (!httpWorkerOnly) await warmDatabasePools()
        if (process.env.AUTH_SERVICE_ONLY !== '1') {
            let stopDatabaseOverviewRefresh: (() => void) | undefined
            const startOverview = () => {
                void warmDatabaseOverview().then(overview => {
                    if (overview?.status === 'unavailable') fastify.log.warn({ message: overview.health.message }, 'Database overview cache started without live metrics')
                }).catch(error => {
                    fastify.log.warn({ error }, 'Failed to warm cached database overview')
                })
                stopDatabaseOverviewRefresh = startDatabaseOverviewRefresh(error => fastify.log.warn({ error }, 'Failed to refresh cached database overview'))
            }
            if (preparing) process.once('SIGUSR2', startOverview)
            else startOverview()
            fastify.addHook('onClose', async () => { stopDatabaseOverviewRefresh?.() })
        }
        if (!runLegacyLogProcessing && process.env.AUTH_SERVICE_ONLY !== '1') {
            fastify.log.info('Legacy Hanasand log processing is disabled; the Logs service owns log analysis and storage')
        }
        if (runLegacyLogProcessing && process.env.AUTH_SERVICE_ONLY !== '1') {
            const stopIngestAccessCounterRefresh = startIngestAccessCounterRefresh(fastify.log)
            fastify.addHook('onClose', async () => { await stopIngestAccessCounterRefresh() })
            const stopDropRateAlertRefresh = startDropRateAlertRefresh(fastify.log)
            fastify.addHook('onClose', async () => { stopDropRateAlertRefresh() })
        }
        if (!httpWorkerOnly && runLegacyLogProcessing && process.env.AUTH_SERVICE_ONLY !== '1') {
            void loadCachedLogMetrics().catch(error => fastify.log.warn({ error }, 'Failed to warm log throughput metrics cache; background refresh will retry'))
            const stopMetricsRefresh = startLogMetricsRefresh()
            fastify.addHook('onClose', async () => { stopMetricsRefresh() })
        }
        if (runLegacyLogProcessing && process.env.AUTH_SERVICE_ONLY !== '1') {
            void loadCachedMostActiveServices().catch(error => fastify.log.warn({ error }, 'Failed to warm most active services cache; background refresh will retry'))
            const stopMostActiveRefresh = startMostActiveServicesRefresh()
            fastify.addHook('onClose', async () => { stopMostActiveRefresh() })
        }
        if (preparing && runLegacyLogProcessing) throw new Error('Legacy processing requires an image deployment')
        if (shouldRunLogsServiceBackgroundTasks()) {
            const startLogs = () => startLogsServiceBackgroundTasks(error => fastify.log.error(
                { error }, 'Logs service background work failed; it will retry',
            ))
            let stopLogs = preparing ? undefined : startLogs()
            if (preparing) process.once('SIGUSR2', () => { stopLogs = startLogs() })
            fastify.addHook('onClose', async () => { stopLogs?.() })
        }
        if (!httpWorkerOnly && runLegacyLogProcessing && process.env.AUTH_SERVICE_ONLY !== '1') {
            const stopProcessing = process.env.LOG_CATCHUP_WORKER_DISABLED === '1'
                ? async () => {}
                : startLogProcessor(() => withEventDatabase(processStoredLogs), error => fastify.log.error({ error }, 'Event log processing failed; will retry'), undefined, undefined, undefined, STORED_LOG_PROCESSOR_JOB_ID)
            const stopLiveProcessing = process.env.LOG_LIVE_WORKER_DISABLED === '1'
                ? async () => {}
                : startLogProcessor(() => withEventDatabase(processLiveLogs), error => fastify.log.error({ error }, 'Event live processing failed; will retry'), () => 100, undefined, 100, LIVE_LOG_PROCESSOR_JOB_ID)
            const stopReprocessing = startLogProcessor(processRuleReprocessJob, error => fastify.log.error({ error }, 'Rule reprocessing failed'), () => 1000, undefined, undefined, RULE_REPROCESSOR_JOB_ID)
            fastify.addHook('onClose', async () => { await Promise.all([stopProcessing(), stopLiveProcessing(), stopReprocessing()]) })
        }
        if (!httpWorkerOnly) {
            let stopDomains: (() => void) | undefined
            let stopPush: (() => void) | undefined
            const beginDomains = () => {
                stopDomains = startDomainChecks()
                stopPush = startMobilePush()
            }
            if (preparing) process.once('SIGUSR2', beginDomains)
            else beginDomains()
            fastify.addHook('onClose', async () => { stopDomains?.(); stopPush?.() })
            let stopSync: (() => void) | undefined
            const beginSync = () => { stopSync = startContractSync() }
            if (preparing) process.once('SIGUSR2', beginSync)
            else beginSync()
            fastify.addHook('onClose', async () => { stopSync?.() })
            let stopAnalytics: (() => void) | undefined
            const startAnalytics = async () => {
                stopAnalytics = await startBackgroundAnalytics(fastify.log, { includeLogAnalytics: runLegacyLogProcessing })
            }
            if (preparing) process.once('SIGUSR2', () => void startAnalytics())
            else await startAnalytics()
            fastify.addHook('onClose', async () => { stopAnalytics?.() })
        }
        if (!httpWorkerOnly && runLegacyLogProcessing && process.env.AUTH_SERVICE_ONLY !== '1') {
            const stopLogTuningRefresh = startLogTuningSnapshotRefresh(fastify.log)
            fastify.addHook('onClose', async () => { stopLogTuningRefresh() })
        }
        if (!httpWorkerOnly && !recoveryReadOnly() && process.env.AUTH_SERVICE_ONLY !== '1' && process.env.RECOVERY_ESSENTIAL_ONLY !== '1') {
            if (config.vm_host_id !== 'staging-disabled' && !deploymentCandidateOnly) {
                let stops: (() => void)[] = []
                const start = () => { stops = [startRecovery(), startTelemetry(), startAutoscaling(), startBackups(),
                    startDatabaseSchedules(), startContinuous(), startTrafficRetention()] }
                if (preparing) process.once('SIGUSR2', start)
                else start()
                fastify.addHook('onClose', async () => { stops.forEach(stop => stop()) })
            }
            const [, stopErrorSummaries] = await Promise.all([
                initializeTrafficSnapshots(),
                initializeErrorSummaries(),
            ])
            fastify.addHook('onClose', async () => stopErrorSummaries())
        }
        const initialized = performance.now()
        await fastify.listen({ port, host: process.env.LISTEN_HOST || '0.0.0.0' })
        fastify.log.info({ initMs: initialized - began, listenMs: performance.now() - initialized }, 'API worker ready')
        if (httpWorkerOnly) return
        if (!recoveryReadOnly() && process.env.AUTH_SERVICE_ONLY !== '1' && process.env.RECOVERY_ESSENTIAL_ONLY !== '1') {
            loadErrorSummary(false)
        }
        if (process.env.SKIP_REPOSITORY_SYNC !== '1') {
            void ensureRepositoryUpToDate().catch(error => {
                fastify.log.warn({ err: error }, 'Failed to warm articles repository')
            })
        }
    } catch (error) {
        fastify.log.error(error)
        process.exit(1)
    }
}

function isMailAdminConfigError(error: unknown) {
    return error instanceof Error && error.message.includes('MAIL_ADMIN_PASSWORD is required')
}

function isBunWebSocketErrorEvent(error: unknown) {
    if (!error || typeof error !== 'object') return false
    const event = error as { constructor?: { name?: string }, isTrusted?: unknown, type?: unknown }
    return event.constructor?.name === 'ErrorEvent'
        || event.isTrusted !== undefined
        || String(error).includes('ErrorEvent')
}

function describeUnknownError(error: unknown) {
    if (error instanceof Error) return error.message
    try {
        return JSON.stringify(error)
    } catch {
        return String(error)
    }
}

function main() {
    start()
    if (preparing) process.once('SIGUSR2', () => {
        cron()
        process.send?.('activated')
    })
    else if (!httpWorkerOnly) cron()
}

main()
