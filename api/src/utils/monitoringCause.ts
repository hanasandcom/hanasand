import { createHash } from 'node:crypto'
import type { queryOnce } from './db.ts'
import { redactSecretBearingText } from './alerts/discordWebhookFile.ts'

// Percentages and engine totals are evidence, not separate incidents.
export function browserWarningCause(message: string) {
    const scores = / · VirusTotal (unavailable|[0-9]+\/[0-9]+) · urlquery (unavailable|[0-9]+)$/.exec(message)
    if (!scores) return null
    if (/ · (?:New flagged download from |Flagged download from |Previously downloaded file flagged · )/.test(message)) return 'browser:download'
    if (parseInt(scores[1], 10) > 0 || Number(scores[2]) > 0) return 'browser:detection'
    if (message.includes(' · Destination changed ')) return 'browser:redirect'
    if (scores.includes('unavailable')) return 'browser:coverage'
    return 'browser:visual'
}

export function monitoringCause(raw: string) {
    const browser = browserWarningCause(raw)
    if (browser) return browser
    const message = redactSecretBearingText(raw).replace(/ Failed after \d+ attempts?\.$/i, '')
        .replace(/\b\d+(?:\.\d+)?\s*(?:milliseconds?|ms|seconds?|minutes?|hours?|days?)\b/gi, '<duration>')
        .replace(/(incoming event rate|processing rate|NPPS\b.*?\))\s+(?:unknown|-?[\d.]+)(?= (below|above))/gi, '$1 <rate>')
        .replace(/Pending backlog: \d+\.?/i, '').replace(/\s+/g, ' ')
        .replace(/(TI delivery has )\d+( retained incidents)/i, '$1<count>$2')
        .replace(/(JSON threshold exceeded: [^=]+?= )-?[\d.]+/i, '$1<value>')
        .replace(/\d+(?:\.\d+)?% used/i, '<usage> used')
        .replace(/^Collection problems: .+/, 'Collection problems')
        .trim()
    if (/^\d+ TI checks unavailable\. TI scraper (?:unreachable:|returned 50[234]\b)/.test(message)) return 'transport:ti-scraper'
    if (/ECONNREFUSED|connection refused/i.test(message)) return 'transport:refused'
    if (/ETIMEDOUT|timed out|timeout exceeded/i.test(message)) return 'transport:timeout'
    if (/EHOSTUNREACH|ENETUNREACH/i.test(message)) return 'transport:unreachable'
    if (/certificate (check|validation) failed/i.test(message)) return 'transport:certificate'
    if (/unable to connect|connection failed/i.test(message)) return 'transport:connection'
    return message
}

type Existing = { summary: string, inactive: boolean, stale: boolean, correlation_key: string, fingerprint: string }

export function matchesIncident(row: Existing, cause: string) {
    const previous = monitoringCause(row.summary)
    if (!row.inactive && !row.stale && previous.startsWith('transport:') && cause.startsWith('transport:')) return true
    if (previous !== cause) return false
    if ((row.inactive || row.stale) && /(?:^HTTP [45]\d\d\b|\breceived HTTP [45]\d\d from the target\.)/i.test(cause)) return false
    // A generic symptom after a gap is not evidence for the old diagnosis.
    return !row.stale || !/^(?:transport:|HTTP [45]\d\d\b|unavailable|monitoring check failed|logs throughput|JSON threshold exceeded: current\.alert)/i.test(cause)
}

// The caller holds the monitoring scope lock. Existing keys are family keys,
// so compare the stored evidence before adopting one. Keep old rows intact.
export async function selectIncident(query: typeof queryOnce, family: string, fingerprint: string, kind: string, message: string, runId: string, automationId: string) {
    const cause = monitoringCause(message)
    const digest = (...parts: string[]) => createHash('sha256').update(JSON.stringify(parts)).digest('hex')
    const specific = digest(family, cause)
    const rows = (await query(`SELECT correlation_key, fingerprint, summary,
        COALESCE(status_override IN ('closed','resolved'), resolved_at IS NOT NULL) AS inactive,
        last_seen_at < NOW() - INTERVAL '24 hours' AS stale
        FROM monitoring_issues WHERE correlation_key IN ($1,$2) AND merged_into IS NULL AND kind=$3
        ORDER BY inactive, last_seen_at DESC FOR UPDATE`, [family, specific, kind])).rows as Existing[]
    const match = rows.find(row => matchesIncident(row, cause))
    if (match) return { key: match.correlation_key, fingerprint: match.fingerprint }
    if (!rows.length) {
        // Old backfills, aliases and configuration changes can still own the
        // unique automation/fingerprint pair even without a matching key.
        const taken = await query('SELECT 1 FROM monitoring_issues WHERE automation_id=$1 AND fingerprint=$2', [automationId, fingerprint])
        return { key: family, fingerprint: taken.rows.length ? digest(fingerprint, family, runId) : fingerprint }
    }
    // Retire only the lookup key of an expired episode. Its history, evidence,
    // notifications and run links stay attached to its original case ID.
    const expired = rows.find(row => row.correlation_key === specific)
    if (expired) await query('UPDATE monitoring_issues SET correlation_key=NULL WHERE correlation_key=$1', [specific])
    return { key: specific, fingerprint: digest(fingerprint, specific, runId) }
}
