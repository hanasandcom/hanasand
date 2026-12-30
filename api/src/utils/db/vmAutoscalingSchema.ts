import run from '#db'

export default async function ensureAutoscaling() {
    await run(`CREATE TABLE IF NOT EXISTS vm_backup_policies (
        name text PRIMARY KEY REFERENCES vms(name) ON DELETE CASCADE,
        vm_owner text NOT NULL, organization_id text, identity text NOT NULL,
        enabled boolean NOT NULL DEFAULT false, archive boolean NOT NULL DEFAULT false,
        retention integer NOT NULL DEFAULT 3 CHECK (retention IN (1,3,7)),
        checked_at timestamptz, last_success timestamptz, note text
    )`)
    await run(`
        CREATE TABLE IF NOT EXISTS vm_cpu_autoscaling (
            name text PRIMARY KEY REFERENCES vms(name) ON DELETE CASCADE ON UPDATE CASCADE,
            actor text NOT NULL, vm_owner text NOT NULL, organization_id text, host text NOT NULL,
            identity text NOT NULL, enabled boolean NOT NULL,
            minimum integer NOT NULL CHECK(minimum >= 1),
            maximum integer NOT NULL CHECK(maximum <= 32 AND maximum > minimum),
            enabled_at timestamptz NOT NULL DEFAULT now(),
            checked_at timestamptz, changed_at timestamptz,
            last_action text, note text NOT NULL
        )
    `)
}
