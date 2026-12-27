import run from '#db'

export async function ensureVmCatalog() {
    await run(`CREATE TABLE IF NOT EXISTS vm_catalog (
        name TEXT PRIMARY KEY REFERENCES vms(name) ON DELETE CASCADE ON UPDATE CASCADE,
        vm_created_at TIMESTAMPTZ NOT NULL,
        power TEXT NOT NULL, desktop BOOLEAN NOT NULL, services JSONB,
        observed_at TIMESTAMPTZ NOT NULL
    )`)
    await run(`ALTER TABLE vm_catalog ADD COLUMN IF NOT EXISTS installed JSONB,
        ADD COLUMN IF NOT EXISTS instance_uuid TEXT,
        ADD COLUMN IF NOT EXISTS inventory_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS executables JSONB`)
}

export async function vmCatalog(actorId: string) {
    const result = await run(`
        SELECT v.name AS id, COALESCE(NULLIF(v.display_name,''),v.name) AS name,
            COALESCE(v.owner,v.created_by) AS owner,
            COALESCE((SELECT name FROM organizations WHERE id = v.organization_id),'Personal') AS organization,
            COALESCE(c.power,'unknown') AS status, c.observed_at AS "observedAt",
            COALESCE(c.desktop,false) OR COALESCE(d.config_image_os,'') ILIKE '%desktop%'
                OR COALESCE(d.config_image_description,'') ILIKE '%desktop%'
                OR COALESCE(c.services ?| array['gdm','gdm3','lightdm','sddm','xrdp'],false) AS desktop,
            concat_ws(' ', nullif(d.config_image_os,''), nullif(d.config_image_version,'')) AS os,
            d.limits_cpu AS cpu, d.limits_memory AS memory, c.installed, c.services,
            c.inventory_at AS "inventoryAt", vm_user_can_manage(v.name,$1) AS "canManage"
        FROM vms v
        LEFT JOIN vm_details d ON d.name=v.name
        LEFT JOIN vm_catalog c ON c.name=v.name AND v.primary_host='inspur'
            AND c.vm_created_at=v.created_at AND c.observed_at>now()-interval '3 minutes'
            AND (d.volatile_uuid IS NULL OR d.volatile_uuid='' OR d.volatile_uuid=c.instance_uuid)
        WHERE v.deleted_at IS NULL AND vm_user_has_access(v.name,$1)
        ORDER BY v.name
    `, [actorId])
    return result.rows
}
