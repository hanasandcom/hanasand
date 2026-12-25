SELECT
    COALESCE(d.name, v.name) AS name,
    v.display_name,
    vm_user_can_manage(v.name, $2) AS can_rename,
    v.owner,
    v.created_by,
    v.access_users,
    v.organization_id,
    (SELECT name FROM organizations WHERE id = v.organization_id) AS organization_name,
    v.deleted_at,
    v.delete_after,
    v.deletion_error,
    v.always_running_premium,
    v.always_running_enabled,
    v.failover_premium,
    v.failover_enabled,
    v.primary_host,
    v.failover_host,
    COALESCE(d.status, 'unknown') AS status,
    'virtual-machine' AS type,
    COALESCE(d.architecture, '') AS architecture,
    COALESCE(v.created_at::text, d.created, '') AS created,
    COALESCE(d.last_used, '') AS last_used,
    COALESCE(d.config_image_description, '') AS config_image_description,
    COALESCE(d.config_image_os, '') AS config_image_os,
    COALESCE(d.config_image_version, '') AS config_image_version,
    COALESCE(d.limits_cpu, '') AS limits_cpu,
    COALESCE(d.limits_memory, '') AS limits_memory,
    COALESCE(d.device_eth0_ipv4_address, '') AS device_eth0_ipv4_address,
    d.last_checked
FROM vms v
LEFT JOIN vm_details d ON LOWER(d.name) = LOWER(v.name)
WHERE (LOWER(v.name) = LOWER($1) OR LOWER(d.name) = LOWER($1))
  AND v.organization_id IS NULL
