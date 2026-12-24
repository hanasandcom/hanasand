-- Keep the VM identity stable. Console logins, guest services, DNS and backups use it.
ALTER TABLE vms ADD COLUMN IF NOT EXISTS display_name TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS vm_display_name_unique ON vms (lower(display_name)) WHERE display_name IS NOT NULL;

-- Names and aliases share a namespace. Serialize concurrent creation and rename
-- under the same key, independent of the caller's lifecycle session lock.
CREATE OR REPLACE FUNCTION check_vm_display_name() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    candidate TEXT;
BEGIN
    FOR candidate IN SELECT DISTINCT lower(n) FROM unnest(ARRAY[NEW.name, NEW.display_name]) AS n
                     WHERE n IS NOT NULL ORDER BY 1
    LOOP
        PERFORM pg_advisory_xact_lock(hashtextextended('vm-name:' || candidate, 0));
    END LOOP;
    IF EXISTS (SELECT 1 FROM vms v
               WHERE v.name <> NEW.name AND (lower(v.display_name) = lower(NEW.name)
               OR lower(v.name) = lower(NEW.display_name))) THEN
        RAISE EXCEPTION 'VM name is in use' USING ERRCODE = '23505';
    END IF;
    RETURN NEW;
END
$$;

CREATE OR REPLACE TRIGGER vm_display_name_guard BEFORE INSERT OR UPDATE OF name, display_name ON vms
    FOR EACH ROW EXECUTE FUNCTION check_vm_display_name();
