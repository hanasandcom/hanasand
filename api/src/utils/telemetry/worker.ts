import config from '#constants'
import { queryOnce, tryWithDatabaseAdvisoryLock, withDatabaseRetryBudget } from '#db'
import { readTelemetry } from '../recovery/sampleApplication.ts'
import { eligible, scopeFor } from './store.ts'
import type { Reading } from './model.ts'

type Policy = { id: string, owner_id: string, vm: string, service: string, born: string, revision: string }

async function current(row: Policy) {
    const id = (await queryOnce(`SELECT d.id FROM ai_deployments d, application_telemetry p
        WHERE p.id=$1 AND p.revision=$2 AND p.enabled AND p.expires>now()
        AND d.vm_name=p.vm AND d.service_name=p.service ORDER BY d.created_at DESC LIMIT 1`,
    [row.id, row.revision])).rows[0]?.id
    if (!id) return null
    const scope = await scopeFor(id, row.owner_id)
    if (!scope || scope.born !== row.born || scope.vm !== row.vm || scope.service !== row.service) return null
    const target = await eligible(id, row.owner_id, scope)
    return target ? { ...target, id } : null
}

export async function collectNext() {
    const row: Policy | undefined = (await queryOnce(`UPDATE application_telemetry SET due=now()+interval '5 minutes'
        WHERE id=(SELECT p.id FROM application_telemetry p JOIN vms v ON v.name=p.vm
        AND p.born=extract(epoch FROM v.created_at)::text AND p.owner_id=v.owner
        WHERE p.enabled AND p.expires>now() AND p.due<=now() AND lower(v.primary_host)=lower($1)
        AND v.deleted_at IS NULL AND v.delete_after IS NULL AND v.organization_id IS NULL
        ORDER BY p.due LIMIT 1 FOR UPDATE OF p SKIP LOCKED) RETURNING *`, [config.vm_host_id])).rows[0]
    if (!row) return false
    await tryWithDatabaseAdvisoryLock('vm-lifecycle:' + row.vm.toLowerCase(), async () => {
        const target = await current(row)
        if (!target) return
        const data: Reading | null = await readTelemetry(row.vm, row.service, target.port, target.path).catch(() => null)
        const verified = await current(row)
        if (!verified || verified.id !== target.id || verified.port !== target.port || verified.path !== target.path) return
        await queryOnce(`INSERT INTO application_samples(policy,deployment,cpu,memory,incoming,outgoing,status,latency)
            SELECT id,$3,$4,$5,$6,$7,$8,$9 FROM application_telemetry
            WHERE id=$1 AND revision=$2 AND enabled AND expires>now()`, [row.id, row.revision, target.id,
            data?.cpu ?? null, data?.memory ?? null, data?.incoming ?? null, data?.outgoing ?? null,
            data?.status ?? null, data?.latency ?? null])
    })
    return true
}

export async function pruneTelemetry() {
    await queryOnce(`DELETE FROM application_samples WHERE (policy,at) IN
        (SELECT policy,at FROM application_samples WHERE at<=now()-interval '7 days' ORDER BY at LIMIT 5000)`)
    await queryOnce(`DELETE FROM application_telemetry WHERE expires<=now()-interval '7 days' AND id IN
        (SELECT id FROM application_telemetry WHERE expires<=now()-interval '7 days' LIMIT 20)`)
}

export function startTelemetry() {
    let busy = false
    let cleanup = 0
    const timer = setInterval(async () => {
        if (busy) return
        busy = true
        try {
            if (Date.now() > cleanup) {
                cleanup = Date.now() + 600000
                await pruneTelemetry()
            }
            if (process.env.DISABLE_APPLICATION_TELEMETRY !== '1') await withDatabaseRetryBudget(3000, collectNext)
        } catch { console.error('Application telemetry queue unavailable') }
        finally { busy = false }
    }, 5000)
    return () => clearInterval(timer)
}
