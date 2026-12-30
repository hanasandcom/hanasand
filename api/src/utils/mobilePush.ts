import { queryOnce } from '#db'
import { decryptRepoSecret } from '#utils/ai/repoCredentialCrypto.ts'

export function validToken(token: unknown): token is string {
    return typeof token==='string' && /^(?:Expo|Exponent)PushToken\[[A-Za-z0-9_-]{10,200}\]$/.test(token)
}

type Target = {device: string; owner_id: string; encrypted_token: string; generation: string; lease: string; ticket: string | null}
type Receipt = { status?: string; id?: string; details?: {error?: string} }

// Expo receives no service name, repository, URL, identity or actionable command.
export async function notify(token: string, device: string, ticket?: string | null, request = fetch): Promise<Receipt | undefined> {
    if (!validToken(token)) throw Error('Invalid token')
    const auth = process.env.EXPO_ACCESS_TOKEN
    const response = await request('https://exp.host/--/api/v2/push/'+(ticket?'getReceipts':'send'),{
        method:'POST', redirect:'error', signal:AbortSignal.timeout(10000),
        headers:{'Content-Type':'application/json', Accept:'application/json',...(auth?{Authorization:'Bearer '+auth}:{})},
        body:JSON.stringify(ticket?{ids:[ticket]}:[{
            to:token, title:'Hanasand', body:'A service alert needs your attention.',
            channelId:'services', sound:'default', ttl:900, data:{kind:'service-alert',device},
        }]),
    })
    if (!response.ok) throw Error('Push service unavailable')
    const { data } = await response.json() as { data: Record<string,Receipt> }
    return data?.[ticket || '0']
}

async function deliver(target: Target) {
    const params = [target.device,target.owner_id,target.generation,target.lease]
    const same = 'device=$1 AND owner_id=$2 AND enrolled=$3::timestamptz AND next_check=$4::timestamptz'
    if (!target.ticket) {
        // Atomically consume all new events in a single reminder. Watch states have no event timestamp.
        const changed = await queryOnce(`WITH source AS (
            SELECT m.device,m.last_watch,coalesce((SELECT string_agg(w.id::text||w.pending,',' ORDER BY w.id)
                FROM ai_production_watches w WHERE w.owner_id=m.owner_id AND w.state='pending'),'') AS pending,
                EXISTS(SELECT 1 FROM ai_deployments d WHERE d.owner_id=m.owner_id AND d.started_by=m.owner_id
                    AND d.status IN ('failed','blocked') AND d.created_at>m.checked_until AND d.created_at>now()-interval '15 minutes')
                OR EXISTS(SELECT 1 FROM service_recovery r WHERE r.owner_id=m.owner_id AND NOT r.enabled
                    AND r.outcome LIKE '%paused%' AND r.last_check>m.checked_until AND r.last_check>now()-interval '15 minutes') AS incident
            FROM mobile_push_devices m WHERE ${same} AND expires>now()
        ) UPDATE mobile_push_devices m SET last_watch=s.pending,checked_until=now() FROM source s
          WHERE m.device=s.device AND m.owner_id=$2 AND m.enrolled=$3::timestamptz AND m.next_check=$4::timestamptz
          RETURNING s.incident OR (s.pending<>'' AND s.pending IS DISTINCT FROM s.last_watch) AS send`,
        params)
        if (!changed.rows[0]?.send) return
    }
    const receipt = await notify(decryptRepoSecret(target.encrypted_token),target.device,target.ticket)
    if (receipt?.details?.error==='DeviceNotRegistered') {
        await queryOnce('DELETE FROM mobile_push_devices WHERE '+same,params)
        return
    }
    if (target.ticket && !receipt) return
    const ticket = !target.ticket && receipt?.status==='ok' && typeof receipt.id==='string' ? receipt.id : null
    await queryOnce(`UPDATE mobile_push_devices SET ticket=$5,ticket_at=now(),last_status=$6 WHERE ${same}`,
        [...params,ticket,receipt?.status==='ok'?(ticket?'submitted':'accepted'):'failed'])
}

export async function pollMobilePush() {
    await queryOnce('DELETE FROM mobile_push_devices WHERE expires<=now()')
    await queryOnce(`UPDATE mobile_push_devices SET ticket=NULL,last_status='receipt expired'
        WHERE ticket IS NOT NULL AND ticket_at < now()-interval '1 hour'`)
    const due = await queryOnce(`UPDATE mobile_push_devices SET next_check=now()+interval '2 minutes'
        WHERE device IN (SELECT device FROM mobile_push_devices WHERE next_check<=now() AND expires>now()
        ORDER BY next_check LIMIT 8 FOR UPDATE SKIP LOCKED) RETURNING *,enrolled::text AS generation,next_check::text AS lease`)
    for (const target of due.rows as Target[]) {
        try { await deliver(target) } catch { console.warn('Mobile alert check unavailable') }
    }
}

export function startMobilePush() {
    let busy = false
    const timer = setInterval(async () => {
        if (busy || process.env.DISABLE_MOBILE_PUSH==='1') return
        busy=true
        try { await pollMobilePush() } catch { console.warn('Mobile alert queue unavailable') }
        finally { busy=false }
    },30000)
    return () => clearInterval(timer)
}
