import run, { queryOnce } from '#db'
import config from '#constants'
import type { Event } from './model.ts'

export async function ensureApplicationTrafficSchema() {
    await run(`CREATE TABLE IF NOT EXISTS application_traffic (
        route_id bigint NOT NULL REFERENCES vm_public_ports(id) ON DELETE CASCADE,
        hostname text NOT NULL, at timestamptz NOT NULL, bytes bigint NOT NULL, ms integer NOT NULL,
        status smallint NOT NULL, visitor bytea
    )`)
    await run('CREATE INDEX IF NOT EXISTS app_traffic_route ON application_traffic(route_id, hostname, at DESC)')
    await run('CREATE INDEX IF NOT EXISTS app_traffic_age ON application_traffic(at)')
}

export async function ingest(events: Event[]) {
    // Require the same upstream and an active route that predates the request.
    await queryOnce(`WITH batch AS (
        SELECT *,to_timestamp(at/1000.0) AS ended,to_timestamp((at-ms)/1000.0) AS started
        FROM jsonb_to_recordset($1::jsonb) AS e(host text,backend text,at bigint,bytes bigint,ms int,status int,visitor text)
    ), matched AS (
        SELECT b.*,p.id FROM batch b JOIN vm_public_ports p ON p.name=split_part(b.host,'.',1)
        AND b.host=p.name||'.hanasand.com' AND p.created_at<=b.started AND p.route_type='http'
        UNION ALL
        SELECT b.*,a.route_id FROM batch b JOIN application_domains a ON a.hostname=b.host
        AND a.created_at<=b.started AND a.valid_until>now() AND b.host NOT LIKE '%.hanasand.com'
    )
    INSERT INTO application_traffic(route_id,hostname,at,bytes,ms,status,visitor)
    SELECT p.id,b.host,b.ended,b.bytes,b.ms,b.status,decode(b.visitor,'hex')
    FROM matched b JOIN vm_public_ports p ON p.id=b.id AND p.route_type='http' AND p.created_at<=b.started
    JOIN vms v ON v.name=p.vm_name AND v.created_at<=b.started AND p.created_by=v.owner AND v.created_by=v.owner
    JOIN vm_details d ON d.name=v.name AND b.backend=d.device_eth0_ipv4_address||':'||p.guest_port::text
    WHERE v.primary_host=$2 AND v.organization_id IS NULL AND v.deleted_at IS NULL AND v.delete_after IS NULL`,
    [JSON.stringify(events), config.vm_host_id])
}

export async function pruneTraffic() {
    await queryOnce(`DELETE FROM application_traffic WHERE ctid IN
        (SELECT ctid FROM application_traffic WHERE at<now()-interval '1 day' ORDER BY at LIMIT 20000 FOR UPDATE SKIP LOCKED)`)
}

export function startTrafficRetention() {
    let pending = false
    const timer = setInterval(async () => {
        if (pending) return
        pending = true
        try { await pruneTraffic() }
        catch { console.error('Application traffic cleanup unavailable') }
        finally { pending = false }
    }, 15000)
    return () => clearInterval(timer)
}
