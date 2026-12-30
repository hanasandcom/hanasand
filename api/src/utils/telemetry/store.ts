import run, { queryOnce, tryWithDatabaseAdvisoryLock } from '#db'
import { ownedTarget } from '../recovery/store.ts'
import { safePath } from './model.ts'

export async function ensureTelemetrySchema() {
    await run(`CREATE TABLE IF NOT EXISTS application_telemetry (
        id text PRIMARY KEY, owner_id text NOT NULL, vm text NOT NULL, service text NOT NULL, born text NOT NULL,
        enabled boolean NOT NULL, expires timestamptz NOT NULL, due timestamptz NOT NULL DEFAULT now(),
        revision text NOT NULL, UNIQUE(owner_id, vm, service, born)
    )`)
    await run(`CREATE TABLE IF NOT EXISTS application_samples (
        policy text REFERENCES application_telemetry(id) ON DELETE CASCADE,
        at timestamptz NOT NULL DEFAULT now(), deployment text NOT NULL, cpu float8, memory float8,
        incoming float8, outgoing float8, status integer, latency float8, PRIMARY KEY(policy, at)
    )`)
    await run('CREATE INDEX IF NOT EXISTS telemetry_due ON application_telemetry(due) WHERE enabled')
    await run('CREATE INDEX IF NOT EXISTS telemetry_expiry ON application_samples(at)')
}

type Scope = { vm: string, service: string, born: string, health: string }
export async function scopeFor(id: string, owner: string): Promise<Scope | undefined> {
    return (await queryOnce(`SELECT d.vm_name AS vm, d.service_name AS service, d.healthcheck_url AS health,
        extract(epoch FROM v.created_at)::text AS born FROM ai_deployments d
        JOIN vms v ON v.name=d.vm_name AND v.created_at<=d.created_at
        WHERE d.id=$1 AND d.owner_id=$2 AND d.started_by=$2 AND v.owner=$2 AND v.created_by=$2
        AND v.organization_id IS NULL AND v.deleted_at IS NULL AND v.delete_after IS NULL
        AND NOT EXISTS (SELECT 1 FROM ai_deployments n WHERE n.vm_name=d.vm_name AND n.service_name=d.service_name
            AND n.id<>d.id AND n.created_at>=d.created_at)`, [id, owner])).rows[0]
}

export async function eligible(id: string, owner: string, scope: Scope) {
    if (process.env.DISABLE_APPLICATION_TELEMETRY === '1') return null
    const target = await ownedTarget(id, owner)
    if (target?.vm !== scope.vm || target.service !== scope.service) return null
    const prefix = 'http://127.0.0.1:' + target.port
    const path = scope.health?.slice(prefix.length)
    return scope.health?.startsWith(prefix) && safePath(path) ? { ...target, path } : null
}

export async function history(id: string, owner: string) {
    const scope = await scopeFor(id, owner)
    if (!scope) return null
    const { vm, service, born } = scope
    const policy = (await queryOnce(`SELECT id, enabled AND expires>now() AS enabled, expires, revision
        FROM application_telemetry WHERE owner_id=$1 AND vm=$2 AND service=$3 AND born=$4`, [owner, vm, service, born])).rows[0]
    const rows = policy ? (await queryOnce(`SELECT at, deployment, cpu, memory, incoming, outgoing, status, latency
        FROM application_samples WHERE policy=$1 AND at>now()-interval '7 days' ORDER BY at DESC LIMIT 2016`, [policy.id])).rows : []
    return { enabled: policy?.enabled ?? false, revision: policy?.revision ?? '', expires: policy?.expires,
        path: (await eligible(id, owner, scope))?.path, rows: rows.reverse() }
}

export async function configure(id: string, owner: string, action: string, revision: string) {
    const lock = await tryWithDatabaseAdvisoryLock('telemetry-owner:' + owner, async () => {
        const scope = await scopeFor(id, owner)
        if (!scope) return false
        const keys = [owner, scope.vm, scope.service, scope.born, revision]
        const where = 'owner_id=$1 AND vm=$2 AND service=$3 AND born=$4 AND revision=$5'
        if (action === 'erase') {
            return !!(await queryOnce('DELETE FROM application_telemetry WHERE ' + where, keys)).rowCount
        }
        if (action === 'disable') {
            return !!(await queryOnce('UPDATE application_telemetry SET enabled=false, revision=$6, expires=now() WHERE ' + where,
                [...keys, crypto.randomUUID()])).rowCount
        }
        if (action !== 'enable' || !await eligible(id, owner, scope)) return false
        const count = await queryOnce('SELECT 1 FROM application_telemetry WHERE owner_id=$1 AND enabled AND expires>now() LIMIT 5', [owner])
        if (count.rows.length >= 5) return false
        if (revision) {
            return !!(await queryOnce(`UPDATE application_telemetry SET enabled=true, revision=$6, due=now(),
                expires=now()+interval '30 days' WHERE ${where} AND (NOT enabled OR expires<=now())`, [...keys, crypto.randomUUID()])).rowCount
        }
        return !!(await queryOnce(`INSERT INTO application_telemetry (owner_id,vm,service,born,id,revision,enabled,expires)
            VALUES ($1,$2,$3,$4,$5,$6,true,now()+interval '30 days') ON CONFLICT DO NOTHING`,
        [...keys.slice(0, 4), crypto.randomUUID(), crypto.randomUUID()])).rowCount
    })
    return lock.acquired && lock.result
}
