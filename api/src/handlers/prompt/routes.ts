import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { hanasandOrganizationSession, thesisCredentials } from '#utils/thesisAccess.ts'
import { readPromptPortalState, readPromptPortalFile } from './store.ts'
import * as queue from './queue.ts'
import * as worker from './worker.ts'

const bodyLimit = 10 * 1024 * 1024
let pending = Promise.resolve()

// Serialize each read-modify-write, including worker claims, in the API process.
function serialize(task: () => Promise<Response>) {
    const result = pending.then(task)
    pending = result.then(() => undefined, () => undefined)
    return result
}

async function member(req: FastifyRequest, reply: FastifyReply) {
    const { id, token, deviceProof } = thesisCredentials(req)
    let session
    try {
        session = id && token ? await hanasandOrganizationSession(id, token, deviceProof, req) : null
    } catch {
        reply.code(503).send({ error: 'Membership check unavailable.' })
        return
    }
    if (!session) reply.code(401).send({ error: 'Sign in required.' })
    else if (!session.organizationMember) reply.code(403).send({ error: 'Hanasand membership required.' })
    else return session.user.id
}

function asRequest(req: FastifyRequest) {
    const headers = new Headers()
    if (req.headers.authorization) headers.set('authorization', req.headers.authorization)
    if (req.headers['content-type']) headers.set('content-type', req.headers['content-type'])
    const body = Buffer.isBuffer(req.body) ? new Uint8Array(req.body) : JSON.stringify(req.body)
    return new Request('https://api.hanasand.com' + req.url, { method: req.method, headers, body })
}

export default async function promptRoutes(app: FastifyInstance) {
    app.addContentTypeParser('multipart/form-data', { parseAs: 'buffer', bodyLimit }, (_, body, done) => done(null, body))
    app.addHook('onRequest', async (_, reply) => { reply.header('Cache-Control', 'private, no-store') })
    app.route({
        url: '/prompt', method: ['GET', 'POST'], bodyLimit, exposeHeadRoute: false,
        async handler(req, reply) {
            const owner = await member(req, reply)
            if (!owner) return reply
            const request = asRequest(req)
            const handler = req.method === 'GET' ? queue.GET : queue.POST
            const response = await serialize(() => handler(request, owner))
            return reply.code(response.status).send(await response.json())
        },
    })
    app.route({
        url: '/prompt/worker', method: ['GET', 'POST'], exposeHeadRoute: false,
        async handler(req, reply) {
            const request = asRequest(req)
            const handler = req.method === 'GET' ? worker.GET : worker.POST
            const response = await serialize(() => handler(request))
            return reply.code(response.status).send(await response.json())
        },
    })
    app.get('/prompt/file', async (req, reply) => {
        const params = new URL(req.url, 'https://api.hanasand.com').searchParams
        const grant = worker.validFileGrant(params)
        const owner = grant ? null : await member(req, reply)
        if (!grant && !owner) return reply
        const state = await readPromptPortalState()
        const item = state.items.find(i => i.id === params.get('itemId') && (grant || i.ownerId === owner))
        const file = item?.files.find(f => f.id === params.get('fileId'))
        if (!file) return reply.code(404).send({ error: 'File not found.' })
        reply.header('X-Content-Type-Options', 'nosniff').header('Content-Disposition', 'attachment')
        return reply.type(file.type).send(await readPromptPortalFile(file.path))
    })
}
