import { registerApplicationTraffic } from './routes/applicationTraffic.ts'
import { registerApplicationOverview } from './routes/applicationOverview.ts'
import { registerManagedDatabases } from './routes/managedDatabases.ts'
import { registerComposePublication } from './routes/composePublication.ts'
import { registerApplicationOperations } from './routes/applicationOperations.ts'
import { registerApplicationCompose } from './routes/applicationCompose.ts'
import { registerBusinessReport } from './routes/businessReport.ts'
import { registerMobilePush } from './routes/mobilePush.ts'
import { registerApplicationDomains } from './routes/applicationDomains.ts'
import { registerVmBackups } from './routes/vmBackups.ts'
import { registerServiceConsole } from './routes/serviceConsole.ts'
import { registerServiceRecovery } from './routes/serviceRecovery.ts'
import { registerAutoscaling } from './routes/vmAutoscaling.ts'
import { registerSnapshots } from './routes/vmSnapshots.ts'
import { registerMonitorGrants } from './utils/monitorGrant.ts'
import type { FastifyInstance } from 'fastify'
import { startLoadTestQueue } from './handlers/test/follow.ts'
import { registerCoreRoutes } from './routes/core.ts'
import { registerUserContentRoutes } from './routes/userContent.ts'
import { registerOrganizationsAndComputeRoutes } from './routes/organizationsAndCompute.ts'
import { registerPlatformOperationsRoutes } from './routes/platformOperations.ts'
import { registerObservabilityRoutes } from './routes/observability.ts'
import promptRoutes from './handlers/prompt/routes.ts'
import publicTiApi from './handlers/ti/publicApi.ts'
import tokenWrapper from './utils/auth/tokenWrapper.ts'

/**
 * Defines the routes available in the API.
 *
 * @param fastify Fastify Instance
 */
export default async function apiRoutes(fastify: FastifyInstance) {
    fastify.addHook('preHandler', async (req, res) => {
        const token = req.headers['x-impersonation-token']
        if (!token) return
        const auth = await tokenWrapper(req, res)
        if (!auth.valid && !res.sent) return res.status(401).send({ error: auth.error || 'Unauthorized.' })
    })
    if (process.env.API_PREPARE_RELEASE === '1') process.once('SIGUSR2', startLoadTestQueue)
    else if (process.env.API_HTTP_ONLY !== '1') startLoadTestQueue()

    registerMonitorGrants(fastify)
    registerBusinessReport(fastify)
    registerServiceRecovery(fastify)
    registerVmBackups(fastify)
    registerServiceConsole(fastify)
    registerApplicationDomains(fastify)
    registerMobilePush(fastify)
    registerApplicationCompose(fastify)
    registerComposePublication(fastify)
    registerManagedDatabases(fastify)
    registerApplicationTraffic(fastify)
    registerApplicationOverview(fastify)
    registerApplicationOperations(fastify)
    registerAutoscaling(fastify)
    registerSnapshots(fastify)
    await registerCoreRoutes(fastify)
    await registerUserContentRoutes(fastify)
    await registerOrganizationsAndComputeRoutes(fastify)
    await registerPlatformOperationsRoutes(fastify)
    await registerObservabilityRoutes(fastify)
    await fastify.register(promptRoutes)
    await fastify.register(publicTiApi, { prefix: '/v1' })
}
