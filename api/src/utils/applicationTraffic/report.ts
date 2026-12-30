import { queryOnce } from '#db'

const aggregate = `count(*)::int AS requests, count(DISTINCT visitor)::int AS visitors,
    count(visitor)::int AS identified, sum(bytes)::float8 AS bytes,
    count(*) FILTER (WHERE status BETWEEN 400 AND 499)::int AS client,
    count(*) FILTER (WHERE status>=500)::int AS server,
    percentile_disc(.95) WITHIN GROUP (ORDER BY ms) AS p95`

export async function report(deployment: string, owner: string, host: string, hours: number) {
    const result = await queryOnce(`WITH routes AS (
        SELECT p.id, p.name, greatest(p.created_at,d.created_at,v.created_at) AS since
        FROM ai_deployments d JOIN vms v ON v.name=d.vm_name AND v.created_at<=d.created_at
        JOIN vm_public_ports p ON p.vm_name=v.name AND p.route_type='http' AND p.created_by=$2
        AND (p.guest_port::text=substring(d.healthcheck_url from '^http://127[.]0[.]0[.]1:([0-9]+)/')
            OR EXISTS (SELECT 1 FROM application_stack_routes s WHERE s.route_id=p.id AND s.owner_id=$2
                AND s.vm=d.vm_name AND s.service=d.service_name))
        WHERE d.id::text=$1 AND d.owner_id=$2 AND d.started_by=$2 AND d.status='running'
        AND v.owner=$2 AND v.created_by=$2 AND v.organization_id IS NULL AND v.deleted_at IS NULL AND v.delete_after IS NULL
        AND NOT EXISTS (SELECT 1 FROM ai_deployments n WHERE n.vm_name=d.vm_name AND n.service_name=d.service_name
            AND n.id<>d.id AND n.created_at>=d.created_at)
    ), hosts AS (
        SELECT id,name||'.hanasand.com' AS host,since FROM routes
        UNION ALL
        SELECT r.id,a.hostname,greatest(r.since,a.created_at) FROM routes r
        JOIN application_domains a ON a.route_id=r.id AND a.valid_until>now()
    ), selected AS (
        SELECT id,host,greatest(since,now()-$4::int*interval '1 hour') AS since FROM hosts
        WHERE ($3='' OR host=$3) ORDER BY host LIMIT 1
    ), events AS MATERIALIZED (
        SELECT e.*,date_bin(CASE WHEN $4::int=1 THEN interval '5 minutes' ELSE interval '1 hour' END,
            e.at,'2000-01-01'::timestamptz) AS bucket
        FROM selected s JOIN application_traffic e ON e.route_id=s.id AND e.hostname=s.host
        AND e.at>=s.since AND e.at<=now() AND e.at-e.ms*interval '1 millisecond'>=s.since
        ORDER BY e.at DESC LIMIT 100001
    ), stats AS (
        SELECT bucket, ${aggregate} FROM (SELECT * FROM events ORDER BY at DESC LIMIT 100000) e
        GROUP BY GROUPING SETS ((bucket),())
    )
    SELECT ARRAY(SELECT host FROM hosts ORDER BY host) AS hosts, (SELECT host FROM selected) AS host,
        (SELECT since FROM selected) AS since, (SELECT count(*)>100000 FROM events) AS truncated,
        (SELECT row_to_json(t) FROM stats t WHERE bucket IS NULL) AS total,
        (SELECT coalesce(json_agg(t ORDER BY bucket),'[]') FROM stats t WHERE bucket IS NOT NULL) AS points`,
    [deployment, owner, host, hours])
    return result.rows[0]
}
