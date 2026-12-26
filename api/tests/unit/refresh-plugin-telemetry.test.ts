import { expect, mock, test } from 'bun:test'
import Fastify from 'fastify'

mock.module('../../src/utils/refresh/queries/stats.ts', () => ({ default: async () => ({ data: { load: 1 } }) }))
mock.module('../../src/utils/refresh/queries/docker.ts', () => ({ default: async () => ({ data: { containers: ['example'] } }) }))
mock.module('../../src/utils/refresh/queries/systemVms.ts', () => ({ default: async () => new Promise(() => {}) }))

const { default: refreshPlugin } = await import('../../src/utils/refresh/fp.ts')

test('host and Docker telemetry stays available when VM inventory stalls', async () => {
    const app = Fastify()
    app.register(refreshPlugin)
    try {
        await app.ready()
        await Bun.sleep(1)
        const snapshot = JSON.parse(app.systemSnapshot!.toString())
        expect(snapshot.systemTelemetry.load).toBe(1)
        expect(snapshot.dockerTelemetry.containers).toEqual(['example'])
        expect(snapshot.vms).toBeUndefined()
    } finally {
        await app.close()
    }
})
