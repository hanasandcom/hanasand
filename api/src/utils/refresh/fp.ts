import config from '#constants'
import fp from 'fastify-plugin'
import getStats from './queries/stats.ts'
import getDocker from './queries/docker.ts'
import systemVms from './queries/systemVms.ts'
import { runTrackedBackgroundJob } from '../backgroundJobRuntime.ts'

export default fp(async (fastify) => {
    // VM hosts can be offline. Do not stall host and Docker telemetry while
    // waiting for inventory, or report an unavailable inventory as zero VMs.
    let inventory: Awaited<ReturnType<typeof systemVms>> | undefined
    let sampledAt = 0
    let pending = false
    function refreshInventory() {
        if (pending) return
        pending = true
        void systemVms().then(value => {
            inventory = value
            sampledAt = Date.now()
        }).catch(error => {
            fastify.log.warn({ error }, 'VM snapshot refresh failed')
        }).finally(() => { pending = false })
    }

    let refreshing = false
    async function refreshQueries() {
        if (refreshing) return
        refreshing = true
        try {
            refreshInventory()
            const [stats, docker] = await Promise.all([getStats(), getDocker()])
            const recentInventory = Date.now() - sampledAt <= 30_000 ? inventory : undefined
            fastify.stats = Buffer.from(JSON.stringify(stats))
            fastify.docker = Buffer.from(JSON.stringify(docker))
            fastify.systemSnapshot = Buffer.from(JSON.stringify({ systemTelemetry: stats.data, dockerTelemetry: docker.data, ...recentInventory, generated_at: new Date().toISOString() }))
            fastify.log.debug('Cached queries refreshed')
        } catch (error) {
            fastify.log.warn({ error }, 'Cached query refresh failed')
        } finally {
            refreshing = false
        }
    }

    // Do not hold Fastify startup on VM/host telemetry or cache queries. A
    // slow host snapshot must not keep the production API out of service.
    let timer: ReturnType<typeof setInterval> | undefined
    function startRefresh() {
        void runTrackedBackgroundJob('api-hot-cache-refresh', refreshQueries).catch(error => {
            fastify.log.warn({ error }, 'Initial cached query refresh failed; background refresh will retry')
        })
        timer = setInterval(() => void runTrackedBackgroundJob('api-hot-cache-refresh', refreshQueries), config.CACHE_TTL_HOT)
    }
    if (process.env.API_PREPARE_RELEASE === '1') process.once('SIGUSR2', startRefresh)
    else startRefresh()
    fastify.addHook('onClose', async () => { clearInterval(timer) })
})
