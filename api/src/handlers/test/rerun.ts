import tokenWrapper from '#utils/auth/tokenWrapper.ts'
import type { FastifyReply, FastifyRequest } from 'fastify'
import run from '#db'
import { enqueueLoadTestRun } from './follow.ts'

export default async function rerunTest(req: FastifyRequest, res: FastifyReply) {
    res.header('Cache-Control', 'no-store')
    const { id } = (req.params as { id: string }) ?? {}
    if (!id) {
        return res.status(400).send({ error: 'Missing test id.' })
    }

    const result = await run('SELECT id, status, owner_id FROM load_tests WHERE id = $1', [id])
    const test = result.rows[0]
    if (!test) {
        return res.status(404).send({ error: 'Test not found.' })
    }

    if (test.status === 'queued' || test.status === 'running') {
        return res.status(409).send({ error: 'Test is already running.' })
    }

    if (test.owner_id) {
        const auth = await tokenWrapper(req, res)
        if (!auth.valid || auth.id !== test.owner_id) return res.status(403).send({ error: 'Only the owner may rerun this test.' })
    }
    try { await enqueueLoadTestRun(id, true) }
    catch (error) {
        if ((error as { code?: string }).code === 'P0429') return res.status(429).send({ error: 'Monthly test limit reached.' })
        throw error
    }

    return res.send({ ok: true, status: 'queued' })
}
