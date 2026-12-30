import { freeUsageSchema } from './freeUsage.ts'
import run from '#db'

// Charge accepted work in its own transaction. Conflicting inserts and failed
// transactions roll back the meter along with the resource.
export const packageSchema = `
${freeUsageSchema}
UPDATE billing_entitlements SET quotas=jsonb_set(quotas,'{compute}','3'::jsonb),updated_at=now()
WHERE plan_id='workspace-package' AND active AND (quotas->>'compute')::int < 3;
CREATE TABLE IF NOT EXISTS billing_remote_usage (
    user_id text NOT NULL, metric text NOT NULL, period_start timestamptz NOT NULL,
    used bigint NOT NULL, days jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(user_id,metric)
);
CREATE TABLE IF NOT EXISTS billing_daily_usage (
    user_id text NOT NULL, day date NOT NULL, quota_key text NOT NULL,
    amount bigint NOT NULL CHECK (amount >= 0), PRIMARY KEY(user_id,day,quota_key)
);
CREATE OR REPLACE FUNCTION billing_record_daily() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE delta bigint := NEW.used;
BEGIN
    IF TG_OP='UPDATE' THEN delta := delta - OLD.used; END IF;
    IF delta > 0 THEN
        INSERT INTO billing_daily_usage(user_id,day,quota_key,amount)
        VALUES(NEW.user_id,(now() AT TIME ZONE 'UTC')::date,NEW.quota_key,delta)
        ON CONFLICT(user_id,day,quota_key) DO UPDATE SET amount=billing_daily_usage.amount+excluded.amount;
    END IF;
    RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER billing_usage_daily AFTER INSERT OR UPDATE OF used ON billing_usage
FOR EACH ROW EXECUTE FUNCTION billing_record_daily();

CREATE OR REPLACE FUNCTION billing_admit_resource() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    payer text;
    metric text := TG_ARGV[0];
    cycle timestamptz;
    allowance integer;
    consumption integer;
BEGIN
    IF metric='compute' THEN
        IF NEW.deleted_at IS NOT NULL THEN RETURN NEW; END IF;
        IF TG_OP='UPDATE' AND OLD.deleted_at IS NULL AND OLD.owner=NEW.owner THEN RETURN NEW; END IF;
        payer := NEW.owner;
    ELSE
        payer := NEW.owner_id;
        IF metric='checks' AND TG_OP='UPDATE' THEN
            IF NEW.status <> 'queued' OR OLD.status='queued' THEN RETURN NEW; END IF;
        END IF;
    END IF;
    IF payer IS NULL THEN RETURN NEW; END IF;
    SELECT (e.quotas->>metric)::int, s.current_period_start INTO allowance,cycle
    FROM billing_entitlements e JOIN billing_subscriptions s ON s.user_id=e.user_id
        AND s.plan_id=e.plan_id AND s.stripe_subscription_id=e.quotas->>'subscriptionId'
    WHERE e.user_id=payer AND e.plan_id='workspace-package' AND e.active AND s.status='active'
      AND now()>=s.current_period_start AND now()<s.current_period_end;
    IF NOT FOUND THEN
        IF metric='compute' THEN
            SELECT f.allowance INTO allowance FROM billing_free_compute f WHERE f.user_id=payer;
        ELSE
            SELECT (quotas->>metric)::int,starts INTO allowance,cycle FROM billing_free_accounts WHERE user_id=payer;
        END IF;
        IF NOT FOUND THEN RETURN NEW; END IF;
    END IF;
    IF metric='compute' THEN
        PERFORM pg_advisory_xact_lock(hashtextextended('compute:'||payer,0));
        SELECT count(*) INTO consumption FROM vms WHERE owner=payer AND deleted_at IS NULL;
    ELSE
        INSERT INTO billing_usage(user_id,quota_key,period_start,used)
        VALUES(payer,metric,cycle,1)
        ON CONFLICT(user_id,quota_key,period_start) DO UPDATE SET used=billing_usage.used+1,updated_at=now()
        RETURNING used INTO consumption;
    END IF;
    IF consumption>allowance THEN RAISE EXCEPTION 'Package limit reached for %',metric USING ERRCODE='P0429'; END IF;
    RETURN NEW;
END $$;
DO $$
BEGIN
    IF to_regclass('vms') IS NOT NULL THEN
        CREATE OR REPLACE TRIGGER billing_compute AFTER INSERT OR UPDATE OF owner,deleted_at ON vms
            FOR EACH ROW EXECUTE FUNCTION billing_admit_resource('compute');
    END IF;
    IF to_regclass('browser_runs') IS NOT NULL THEN
        CREATE OR REPLACE TRIGGER billing_browser AFTER INSERT ON browser_runs
            FOR EACH ROW EXECUTE FUNCTION billing_admit_resource('browser');
    END IF;
    IF to_regclass('load_tests') IS NOT NULL THEN
        CREATE OR REPLACE TRIGGER billing_checks AFTER INSERT OR UPDATE OF status ON load_tests
            FOR EACH ROW EXECUTE FUNCTION billing_admit_resource('checks');
    END IF;
END $$;
`

export default async function ensurePackageUsage() {
    await run(packageSchema)
}
