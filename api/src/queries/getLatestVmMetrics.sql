-- Seek to the start of this VM's range in (name, created_at DESC).
-- Equality inside LIMIT lets PostgreSQL scan the entire timestamp index for
-- every VM with no samples. Reject the next VM's row after the bounded seek.
SELECT latest.*
FROM vms v
JOIN LATERAL (
    SELECT * FROM vm_metrics m WHERE m.name >= v.name
    ORDER BY m.name, m.created_at DESC LIMIT 1
) latest ON latest.name = v.name
ORDER BY latest.name;
