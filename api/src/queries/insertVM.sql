INSERT INTO vms (name, owner, created_by, access_users, created_at)
VALUES ($1, $2, $3, $4, NOW())
ON CONFLICT (name) 
DO UPDATE SET
    owner = EXCLUDED.owner,
    created_by = EXCLUDED.created_by,
    access_users = EXCLUDED.access_users
RETURNING *;
