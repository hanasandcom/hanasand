import { createHash } from 'node:crypto'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { queryOnce } from '#db'
import tokenWrapper from '#utils/auth/tokenWrapper.ts'
import { encryptRepoSecret } from '#utils/ai/repoCredentialCrypto.ts'
import { validToken } from '../utils/mobilePush.ts'

async function account(req: FastifyRequest, res: FastifyReply) {
    res.header('Cache-Control','private, no-store')
    const auth = await tokenWrapper(req,res)
    if (!auth.valid || !auth.id || auth.impersonating || req.headers['x-impersonating-id'] || req.headers['x-impersonation-token']
        || req.headers['x-api-key'] || ('apiKeyAuth' in req && req.apiKeyAuth) || req.headers['sec-fetch-site']==='cross-site') {
        if (!res.sent) res.code(403).send({ error: 'A personal session is required.' })
        return
    }
    return auth.id
}

export function registerMobilePush(app: FastifyInstance) {
    for (const action of ['register','remove']) {
        app.post('/mobile-push/'+action, { bodyLimit: 1024 }, async (req,res) => {
            const owner = await account(req,res)
            if (!owner) return
            const { device, token, consent } = (req.body || {}) as Record<string,unknown>
            if (typeof device!=='string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(device)) {
                return res.code(400).send({error:'Invalid device.'})
            }
            if (action==='remove') {
                await queryOnce('DELETE FROM mobile_push_devices WHERE device=$1 AND owner_id=$2',[device,owner])
                return {ok:true}
            }
            if (consent!==true || !validToken(token)) return res.code(400).send({error:'Confirm notification permission.'})
            const hash = createHash('sha256').update(token).digest('hex')
            const result = await queryOnce(`INSERT INTO mobile_push_devices (device,owner_id,token_hash,encrypted_token)
                SELECT $1,$2,$3,$4 WHERE (SELECT count(*) FROM mobile_push_devices
                    WHERE owner_id=$2 AND expires>now() AND token_hash<>$3)<10
                ON CONFLICT(token_hash) DO UPDATE SET device=excluded.device,owner_id=excluded.owner_id,
                    encrypted_token=excluded.encrypted_token,enrolled=now(),expires=excluded.expires,
                    next_check=now(),checked_until=now(),last_watch=NULL,ticket=NULL,ticket_at=NULL,last_status=NULL
                RETURNING device`,[device,owner,hash,encryptRepoSecret(token)])
            if (!result.rows.length) return res.code(409).send({error:'Too many active devices.'})
            return {ok:true}
        })
    }
}
