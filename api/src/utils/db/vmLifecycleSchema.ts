import { warmReserve } from '../vms/warmReserve.ts'
import run from '#db'
import { loadSQL } from '../loadSQL.ts'
import { ensureColumn, ensureConstraint } from './existingSchema.ts'
import { backfillVmHostAssignments } from './vmHostBackfill.ts'
import { resolveVmHostId } from '../vms/hostConfig.ts'

export default async function ensureVmLifecycleSchema() {
    const guard = await run(`
        SELECT 1 FROM pg_trigger WHERE tgrelid = 'vms'::regclass AND tgname = 'vm_display_name_guard'
    `)
    if (!guard.rows.length) await run(await loadSQL('ensureVmDisplayNames.sql'))
    await ensureColumn(run, 'vms', 'always_running_premium', 'ALTER TABLE vms ADD COLUMN IF NOT EXISTS always_running_premium BOOLEAN NOT NULL DEFAULT FALSE')
    await ensureColumn(run, 'vms', 'always_running_enabled', 'ALTER TABLE vms ADD COLUMN IF NOT EXISTS always_running_enabled BOOLEAN NOT NULL DEFAULT FALSE')
    await ensureColumn(run, 'vms', 'failover_premium', 'ALTER TABLE vms ADD COLUMN IF NOT EXISTS failover_premium BOOLEAN NOT NULL DEFAULT FALSE')
    await ensureColumn(run, 'vms', 'failover_enabled', 'ALTER TABLE vms ADD COLUMN IF NOT EXISTS failover_enabled BOOLEAN NOT NULL DEFAULT FALSE')
    await ensureColumn(run, 'vms', 'primary_host', 'ALTER TABLE vms ADD COLUMN IF NOT EXISTS primary_host TEXT NOT NULL DEFAULT $$ovhcloud$$')
    await ensureColumn(run, 'vms', 'metrics_missing_acknowledged_host', 'ALTER TABLE vms ADD COLUMN IF NOT EXISTS metrics_missing_acknowledged_host TEXT')
    await ensureColumn(run, 'vms', 'failover_host', 'ALTER TABLE vms ADD COLUMN IF NOT EXISTS failover_host TEXT')
    await ensureColumn(run, 'vms', 'deleted_at', 'ALTER TABLE vms ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ')
    await ensureColumn(run, 'vms', 'delete_after', 'ALTER TABLE vms ADD COLUMN IF NOT EXISTS delete_after TIMESTAMPTZ')
    await ensureColumn(run, 'vms', 'deletion_restore', 'ALTER TABLE vms ADD COLUMN IF NOT EXISTS deletion_restore JSONB')
    await ensureColumn(run, 'vms', 'deletion_error', 'ALTER TABLE vms ADD COLUMN IF NOT EXISTS deletion_error TEXT')
    await ensureColumn(run, 'vms', 'created_at', 'ALTER TABLE vms ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ')
    await ensureColumn(run, 'vms', 'powered_off_at', 'ALTER TABLE vms ADD COLUMN IF NOT EXISTS powered_off_at TIMESTAMPTZ')
    await run(`UPDATE vms SET owner = 'administrator', created_by = 'administrator'
        WHERE name ~ $1 AND organization_id IS NULL AND (owner IS NULL OR owner = 'ownerless')`, [warmReserve.source])
    await run(`UPDATE vms SET owner = 'eirikhanasand', created_by = 'eirikhanasand',
        created_at = TIMESTAMPTZ '2026-08-01 00:00:00+00'
        WHERE owner IS NULL OR owner = 'ownerless'`)
    await run('UPDATE vms SET created_at = NOW() WHERE created_at IS NULL')
    await ensureConstraint(run, 'vms', 'vms_owner_required_check', 'CHECK ((owner IS NOT NULL))',
        'ALTER TABLE vms DROP CONSTRAINT IF EXISTS vms_owner_required_check; ALTER TABLE vms ADD CONSTRAINT vms_owner_required_check CHECK (owner IS NOT NULL)')
    await ensureConstraint(run, 'vms', 'vms_owner_not_ownerless_check', 'CHECK ((owner <> \'ownerless\'::text))',
        'ALTER TABLE vms DROP CONSTRAINT IF EXISTS vms_owner_not_ownerless_check; ALTER TABLE vms ADD CONSTRAINT vms_owner_not_ownerless_check CHECK (owner <> \'ownerless\')')
    await run(`UPDATE vms v SET powered_off_at = d.last_checked
        FROM vm_details d
        WHERE v.name = d.name AND v.owner = 'anonymous' AND v.deleted_at IS NULL
          AND v.powered_off_at IS NULL AND LOWER(d.status) = 'stopped'
          AND d.last_checked <= NOW() - INTERVAL '24 hours'`)
    await backfillVmHostAssignments(resolveVmHostId(), run)
    await ensureConstraint(run, 'vm_details', 'vm_details_name_fkey', 'FOREIGN KEY (name) REFERENCES vms(name) ON UPDATE CASCADE ON DELETE CASCADE',
        'ALTER TABLE vm_details DROP CONSTRAINT IF EXISTS vm_details_name_fkey; ALTER TABLE vm_details ADD CONSTRAINT vm_details_name_fkey FOREIGN KEY (name) REFERENCES vms(name) ON DELETE CASCADE ON UPDATE CASCADE')
}
