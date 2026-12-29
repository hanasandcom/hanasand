import type { FastifyReply, FastifyRequest } from 'fastify'
import run from '#db'
import tokenWrapper from '#utils/auth/tokenWrapper.ts'

async function viewer(req: FastifyRequest, reply: FastifyReply) {
    reply.header('Cache-Control','private, no-store')
    const auth = await tokenWrapper(req, reply)
    if (!auth.valid || !auth.id || auth.impersonating || auth.authenticatedId !== auth.id) {
        if (!reply.sent) reply.status(401).send({error:'Sign in with your own account.'})
        return null
    }
    return auth.id
}

export async function readMarkers(req: FastifyRequest, reply: FastifyReply) {
    const user = await viewer(req,reply)
    if (!user) return
    const { scope, ids } = (req.method==='POST' ? req.body : req.query) as { scope?: unknown, ids?: unknown } || {}
    if (typeof scope!=='string' || scope.length>128) return reply.status(400).send({error:'Invalid scope.'})
    if (req.method==='POST') {
        if (!Array.isArray(ids) || ids.length>500 || ids.some(id=>typeof id!=='string' || !id || id.length>256 || id.includes('\0'))) {
            return reply.status(400).send({error:'Invalid notification IDs.'})
        }
        await run(`INSERT INTO inbox_receipts(user_id,scope,receipt_ids)
            VALUES ($1,$2,$3::text[]) ON CONFLICT(user_id,scope) DO UPDATE SET
            receipt_ids=ARRAY(SELECT marker FROM unnest(excluded.receipt_ids || inbox_receipts.receipt_ids)
            WITH ORDINALITY AS ids(marker,pos) GROUP BY marker ORDER BY min(pos) LIMIT 500)`,[user,scope,ids])
    }
    const result = await run('SELECT receipt_ids FROM inbox_receipts WHERE user_id=$1 AND scope=$2',[user,scope])
    return reply.send({ ids:result.rows[0]?.receipt_ids || [] })
}

export async function personalEvents(req: FastifyRequest, reply: FastifyReply) {
    const user = await viewer(req,reply)
    if (!user) return
    const events = await run(`SELECT event_type AS title, service, outcome, created_at AS time
        FROM system_events WHERE actor_id=$1 AND created_at>=now()-interval '30 days'
        ORDER BY created_at DESC LIMIT 150`,[user])
    return reply.send({events:events.rows})
}
