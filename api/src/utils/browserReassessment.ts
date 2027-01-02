import { createHash } from 'node:crypto'
import type { AutomationRow } from './automationTypes.ts'
import type { queryOnce } from './db.ts'

type Scope = Pick<AutomationRow, 'id' | 'owner_id' | 'organization_id' | 'monitoring_type'>
type Snapshot = { type: string, label: string, text: string }

// Store hashes only. A moved or retargeted monitor starts a new history.
export function downloadIndex(monitor: Scope, target: string, hashes: string[]): Snapshot {
    const key = [monitor.id, monitor.owner_id, monitor.organization_id ?? null, target]
    const label = 'Download hashes ' + createHash('sha256').update(JSON.stringify(key)).digest('hex')
    return { type: 'log', label, text: [...new Set(hashes.filter(hash => /^[a-f0-9]{64}$/.test(hash)))].slice(0, 50).join('\n') }
}

// Revisit the monitor's own saved downloads on each scheduled check. The shared
// cache contains public VT counts. Never read message metadata or submit samples.
export async function reassessDownloads(query: typeof queryOnce, monitor: Scope, target: string, hashes: string[]) {
    const index = downloadIndex(monitor, target, hashes)
    const artifacts = index.text ? [index] : []
    const changes: string[] = []
    if (monitor.monitoring_type !== 'browser') return { artifacts: [], changes }
    const result = await query(`WITH observed AS (
        SELECT split.hash, max(r.started_at) AS last_seen
        FROM agent_automation_runs r
        CROSS JOIN LATERAL jsonb_array_elements(r.artifacts) item
        CROSS JOIN LATERAL unnest(string_to_array(item->>'text', chr(10))) split(hash)
        WHERE r.automation_id=$1 AND r.owner_id=$2 AND r.status='completed'
          AND r.started_at >= NOW() - INTERVAL '30 days'
          AND item->>'label'=$3 AND split.hash ~ '^[a-f0-9]{64}$'
        GROUP BY split.hash
    )
    SELECT o.hash, v.flagged, v.total, o.last_seen
    FROM observed o JOIN mail_reputation_cache v ON v.resource_type='file' AND v.resource_hash=o.hash::char(64)
    WHERE v.status='known' AND v.expires_at>NOW() AND v.checked_at>o.last_seen
      AND v.flagged>=2 AND v.flagged<=v.total
    ORDER BY v.flagged DESC, o.hash LIMIT 10`, [monitor.id, monitor.owner_id, index.label])
    if (result.rows.length) {
        const text = result.rows.map(row =>
            new Date(row.last_seen).toISOString().slice(0, 10) + ' · ' + row.hash + ' · VirusTotal ' + row.flagged + '/' + row.total)
        artifacts.push({ type: 'log', label: 'Earlier downloads', text: text.join('\n') })
        changes.push('Previously downloaded file flagged · ' + result.rows[0].hash.slice(0, 12))
    }
    return { artifacts, changes }
}
