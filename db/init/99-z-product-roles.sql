-- Standalone app databases only. Production uses the Identity service's migration 009.
BEGIN;
ALTER TABLE roles DROP CONSTRAINT IF EXISTS roles_administrator_priority;
ALTER TABLE roles ADD CONSTRAINT roles_administrator_priority CHECK (
    (id IN ('administrator', 'ti', 'ai', 'images', 'infra') AND priority = 0)
    OR (id NOT IN ('administrator', 'ti', 'ai', 'images', 'infra') AND priority > 0)
);
INSERT INTO roles (id, name, priority, created_by)
VALUES ('ti', 'TI', 0, 'administrator'), ('ai', 'AI', 0, 'administrator'),
       ('images', 'Images', 0, 'administrator'), ('infra', 'Infra', 0, 'administrator')
ON CONFLICT (id) DO UPDATE SET name = excluded.name, priority = excluded.priority;

CREATE OR REPLACE FUNCTION public.assign_product_roles() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
    IF TG_OP = 'UPDATE' AND OLD.account_type = NEW.account_type THEN
        RETURN NEW;
    END IF;
    IF NEW.account_type = 'user' THEN
        INSERT INTO public.user_roles (user_id, role_id, assigned_by)
        SELECT NEW.id, id, 'administrator' FROM public.roles WHERE id IN ('ti', 'ai', 'images', 'infra')
        ON CONFLICT DO NOTHING;
    ELSE
        DELETE FROM public.user_roles WHERE user_id = NEW.id AND role_id IN ('ti', 'ai', 'images', 'infra');
    END IF;
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.assign_product_roles() FROM PUBLIC;
DROP TRIGGER IF EXISTS assign_product_roles ON users;
CREATE TRIGGER assign_product_roles AFTER INSERT OR UPDATE OF account_type ON users
    FOR EACH ROW EXECUTE FUNCTION public.assign_product_roles();

INSERT INTO user_roles (user_id, role_id, assigned_by)
SELECT u.id, r.id, 'administrator' FROM users u CROSS JOIN roles r
WHERE u.account_type = 'user' AND r.id IN ('ti', 'ai', 'images', 'infra')
ON CONFLICT DO NOTHING;
COMMIT;
