import run from '#db'

export function isPreviewName(name: string) {
    return /^preview-[a-f0-9]{20}$/.test(name)
}

// Run under the existing VM lifecycle lock. The reserved prefix alone is never authority to delete.
export async function verifyOwnedPreview(name: string, actor: string) {
    const result = isPreviewName(name) && await run(`
        SELECT 1 FROM vms v
        WHERE v.name=$1 AND v.owner=$2 AND v.created_by=$2 AND v.organization_id IS NULL
            AND v.deleted_at IS NULL AND COALESCE(v.access_users::jsonb, '[]'::jsonb)='[]'::jsonb
            AND EXISTS (
                SELECT 1 FROM system_events e
                WHERE e.event_type='vm.created' AND e.object_type='vm' AND e.object_id=$1
                    AND e.actor_id::text=$2::text AND e.created_at >= v.created_at
                    AND e.context->>'purpose'='deployment-preview'
            )
    `, [name, actor])
    if (!result || !result.rows.length) throw Object.assign(new Error('Only an unshared preview you created can be removed.'),{statusCode:403})
}
