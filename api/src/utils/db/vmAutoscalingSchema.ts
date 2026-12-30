import run from '#db'

export default async function ensureAutoscaling() {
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
