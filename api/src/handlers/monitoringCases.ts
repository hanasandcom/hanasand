import { readableMonitoringMessage } from '#utils/monitoringMessage.ts'
import { isHostMetricsDataWarning } from '#utils/hostCheckMessage.ts'
import type { FastifyReply, FastifyRequest } from 'fastify'
import run from '#db'
import { monitoringCaseReadScope } from '#utils/monitoringCaseAccess.ts'
import { automationWriteScope } from '#utils/automationAccess.ts'
import tokenWrapper from '#utils/auth/tokenWrapper.ts'
import hasHanasandInternalRouteAccess from '#utils/auth/organizationPageAccess.ts'
import { monitoringCaseHistory, monitoringCaseResolution } from '#utils/monitoringCaseWorkflow.ts'
import { loadMonitoringCaseEvents, loadMonitoringRelatedChecks, monitoringCheckDetails } from '#utils/monitoringCaseEvents.ts'
import type { AutomationRow } from '#utils/automations.ts'
import { loadMonitoringIssues } from '#utils/monitoringIssues.ts'
import { mergeMonitoringCaseSet } from '#utils/mergeMonitoringCases.ts'

// Monitoring owns the lifecycle; expose its persisted issues through the shared case surface.
export async function getMonitoringCases(req: FastifyRequest<{ Params: { id?: string }, Querystring: { organizationId?: string, tenantId?: string, eventsPage?: string, eventsAt?: string, view?: string } }>, res: FastifyReply) {
    const boundaryMs = res.elapsedTime
    const started = performance.now()
    const { valid, id } = await tokenWrapper(req, res)
    if (!valid || !id) return res.status(401).send({ error: 'Unauthorized.' })
    const includeAll = (await hasHanasandInternalRouteAccess(req)).valid
    const caseId = req.params.id?.replace(/^MON-/, 'HA-')
    if (caseId && !/^HA-[1-9]\d*$/.test(caseId)) return res.status(404).send({ error: 'Case not found.' })
    const snapshot = req.query.eventsAt || new Date().toISOString()
    if (!Number.isFinite(Date.parse(snapshot))) return res.status(400).send({ error: 'Invalid events timestamp.' })
    const page = Number(req.query.eventsPage || 0)
    if (!Number.isSafeInteger(page) || page < 0 || page > 100000) return res.status(400).send({ error: 'Invalid events page.' })
    const organizationId = req.query.organizationId || null
    if (req.query.tenantId && req.query.tenantId !== (organizationId || id)) return res.status(403).send({ error: 'Invalid case scope.' })
    const summary = !caseId && req.query.view === 'summary'
    if (!caseId && ['count', 'open-count'].includes(req.query.view || '')) {
        const activeOnly = req.query.view === 'open-count'
        const result = await run(`SELECT count(*)::int AS total
            FROM monitoring_issues i JOIN agent_automations a ON a.id = i.automation_id
            WHERE ${monitoringCaseReadScope('a', '$1', '$2')}
              AND (a.organization_id IS NOT DISTINCT FROM $3::text)
              AND i.merged_into IS NULL
              ${activeOnly ? 'AND COALESCE(i.status_override, CASE WHEN i.resolved_at IS NULL THEN \'open\' ELSE \'resolved\' END) IN (\'open\', \'in_progress\', \'escalated\')' : ''}`, [includeAll, id, organizationId])
        res.header('Server-Timing', [...(req.caseBoundaryTiming || []), `count;dur=${(performance.now() - started).toFixed(2)}`].join(', '))
        return res.send({ total: Number(result.rows[0]?.total || 0) })
    }
    // The list needs the latest history timestamp, not the full comments,
    // diagnostics and history bodies. Keep the default API and detail contract.
    const projection = summary ? `i.id, i.automation_id, i.summary, i.kind, i.status_override, i.severity_override,
        i.notifications_enabled, i.resolution, i.first_seen_at, i.last_seen_at, i.resolved_at, i.occurrences,
        GREATEST(i.last_seen_at, (SELECT max((event->>'at')::timestamptz) FROM jsonb_array_elements(i.history) event)) AS updated_at` : 'i.*'
    const authorizedAt = performance.now()
    const result = await run(`SELECT ${projection}, (SELECT count(*)::int FROM monitoring_issue_checks c WHERE c.issue_id=i.id) AS check_count, ${automationWriteScope('a', '$1', '$2')} AS can_manage, a.name AS monitor_name, a.owner_id, a.organization_id, a.target_url, a.monitoring_type, a.timeout_seconds, a.retry_count, a.follow_redirects, a.expected_down, a.upside_down
        FROM monitoring_issues i JOIN agent_automations a ON a.id = i.automation_id
        WHERE ${monitoringCaseReadScope('a', '$1', '$2')}
          AND (a.organization_id IS NOT DISTINCT FROM $3::text)
          AND i.merged_into IS NULL AND ($4::text IS NULL OR i.id = (SELECT COALESCE(merged_into,id) FROM monitoring_issues WHERE id::text=$4))
        ORDER BY i.last_seen_at DESC, i.id DESC`, [includeAll, id, organizationId, caseId?.slice(3) || null])
    const queriedAt = performance.now()
    const items = result.rows.map(row => {
        const monitoringDataProblem = row.target_url === 'system:metrics' && isHostMetricsDataWarning(row.summary || '')
        return {
            canManage: row.can_manage === true, id: `HA-${row.id}`, caseNumber: `HA-${row.id}`, source: 'monitoring',
            title: `HA-${row.id} · ${row.monitor_name}${row.check_count > 1 ? ` (+${row.check_count - 1} ${row.check_count === 2 ? 'check' : 'checks'})` : ''}`, summary: readableMonitoringMessage(row.summary, { monitorName: row.monitor_name, targetUrl: row.target_url, timeoutSeconds: row.timeout_seconds }),
            status: row.status_override || (row.resolved_at ? 'resolved' : 'open'), severity: row.severity_override || (row.kind === 'failure' && !monitoringDataProblem ? 'high' : 'medium'),
            notificationsEnabled: row.notifications_enabled ?? true,
            ...(!summary ? { comments: row.comments || [], diskDiagnostics: row.disk_diagnostics, history: monitoringCaseHistory(row, { monitorName: row.monitor_name, targetUrl: row.target_url, timeoutSeconds: row.timeout_seconds }) } : {}),
            resolution: monitoringCaseResolution(row, { monitorName: row.monitor_name, targetUrl: row.target_url, timeoutSeconds: row.timeout_seconds }),
            assignedOwner: row.owner_id, organizationId: row.organization_id,
            createdAt: row.first_seen_at, lastSeenAt: row.last_seen_at, updatedAt: row.updated_at || (row.history || []).reduce((latest: string, event: { at: string }) => new Date(event.at) > new Date(latest) ? event.at : latest, row.last_seen_at), resolvedAt: row.resolved_at,
            occurrences: row.occurrences, automationId: row.automation_id,
        }
    })
    if (!caseId) {
        const timing = { boundaryMs, authorizationMs: authorizedAt - started, queryMs: queriedAt - authorizedAt, mappingMs: performance.now() - queriedAt }
        res.header('Server-Timing', [...(req.caseBoundaryTiming || []), ...Object.entries(timing).map(([name, duration]) => `${name};dur=${duration.toFixed(2)}`)].join(', '))
        if (res.elapsedTime >= 20) req.log.info({ ...timing, phases: req.caseBoundaryTiming }, 'Slow monitoring cases request')
        return res.send({ items })
    }
    if (!items.length) return res.status(404).send({ error: 'Case not found.' })
    const [issues, relatedChecks, events] = await Promise.all([
        loadMonitoringIssues(items[0].automationId),
        loadMonitoringRelatedChecks(items[0].id.slice(3), items[0].resolvedAt ? new Date(items[0].resolvedAt).toISOString() : snapshot),
        loadMonitoringCaseEvents(items[0].id.slice(3), page, snapshot),
    ])
    return res.send({ case: { ...items[0], ...events, relatedChecks, currentCheck: monitoringCheckDetails(result.rows[0] as AutomationRow), notifications: issues.find(issue => issue.caseNumber === items[0].id)?.notifications || [] } })
}

export async function updateMonitoringCase(req: FastifyRequest<{ Params: { id: string }, Querystring: { organizationId?: string, tenantId?: string }, Body: { status?: string, severity?: string, notificationsEnabled?: boolean, comment?: string, resolutionMethod?: string, confirmResolutionId?: string } }>, res: FastifyReply) {
    const { valid, id, authenticatedId } = await tokenWrapper(req, res)
    if (!valid || !id) return res.status(401).send({ error: 'Unauthorized.' })
    const includeAll = (await hasHanasandInternalRouteAccess(req)).valid
    const caseId = req.params.id.replace(/^MON-/, 'HA-')
    if (!/^HA-[1-9]\d*$/.test(caseId)) return res.status(404).send({ error: 'Case not found.' })
    const organizationId = req.query.organizationId || null
    if (req.query.tenantId && req.query.tenantId !== (organizationId || id)) return res.status(403).send({ error: 'Invalid case scope.' })
    const body = req.body
    if (!body || typeof body !== 'object' || Array.isArray(body) || !Object.keys(body).length
        || Object.keys(body).some(key => !['status', 'severity', 'notificationsEnabled', 'comment', 'resolutionMethod', 'confirmResolutionId'].includes(key))
        || body.status !== undefined && !['open', 'in_progress', 'resolved', 'closed'].includes(body.status)
        || body.severity !== undefined && !['low', 'medium', 'high', 'critical'].includes(body.severity)
        || body.notificationsEnabled !== undefined && typeof body.notificationsEnabled !== 'boolean'
        || body.resolutionMethod !== undefined && (body.resolutionMethod !== 'ai' || !['resolved', 'closed'].includes(body.status || ''))
        || body.confirmResolutionId !== undefined && (typeof body.confirmResolutionId !== 'string' || !body.confirmResolutionId || Object.keys(body).some(key => key !== 'confirmResolutionId'))
        || body.comment !== undefined && (typeof body.comment !== 'string' || !body.comment.trim() || body.comment.length > 5000)) {
        return res.status(400).send({ error: 'Invalid case update. Comments must contain 1–5,000 characters.' })
    }
    if (['closed', 'resolved'].includes(body.status || '') && !body.comment?.trim()) {
        return res.status(400).send({ error: 'Add a resolution comment before resolving this case.' })
    }
    // API credentials cannot attest to a human review, even when owned by a human account.
    const machine = Boolean((req as FastifyRequest & { apiKeyAuth?: unknown }).apiKeyAuth)
    if (body.confirmResolutionId && machine) return res.status(403).send({ error: 'Human confirmation requires a signed-in user.' })
    const actor = authenticatedId || id
    const at = new Date().toISOString()
    const eventId = crypto.randomUUID()
    const comment = body.comment === undefined ? [] : [{ id: eventId, author: actor, actorType: machine ? 'automation' : 'human', body: body.comment.trim(), createdAt: at }]
    const metadata = JSON.stringify({ id: eventId, actor, actorType: machine ? 'automation' : 'human', at, note: body.comment?.trim() })
    const resolution = ['closed', 'resolved'].includes(body.status || '') ? JSON.stringify({ id: eventId, actor, type: body.resolutionMethod === 'ai' ? 'ai' : machine ? 'automation' : 'human', at, note: body.comment!.trim() }) : null
    const awaitingReview = `($10::jsonb->>'type' = 'ai'
        AND o.audit_safe_metadata->'requireAiResolutionReview' = 'true'::jsonb)`
    const nextStatus = `CASE WHEN $11::text IS NOT NULL THEN i.resolution->>'pendingStatus'
        WHEN ${awaitingReview} THEN 'open' ELSE $5::text END`
    const result = await run(`UPDATE monitoring_issues i SET
        status_override = COALESCE(${nextStatus}, i.status_override),
        severity_override = COALESCE($6, i.severity_override),
        notifications_enabled = COALESCE($7, i.notifications_enabled),
        comments = i.comments || $8::jsonb,
        history = i.history || jsonb_build_array($9::jsonb || jsonb_build_object(
            'action', CASE WHEN $11::text IS NOT NULL THEN 'confirmed' WHEN $5::text IS NOT NULL THEN 'status_changed' WHEN $6::text IS NOT NULL THEN 'severity_changed' WHEN $7::boolean IS NOT NULL THEN 'notifications_changed' ELSE 'commented' END,
            'fromStatus', COALESCE(i.status_override, CASE WHEN i.resolved_at IS NULL THEN 'open' ELSE 'resolved' END),
            'toStatus', COALESCE(${nextStatus}, i.status_override, CASE WHEN i.resolved_at IS NULL THEN 'open' ELSE 'resolved' END),
            'fromSeverity', COALESCE(i.severity_override, CASE WHEN i.kind = 'failure' THEN 'high' ELSE 'medium' END),
            'toSeverity', COALESCE($6, i.severity_override, CASE WHEN i.kind = 'failure' THEN 'high' ELSE 'medium' END),
            'notificationsEnabled', COALESCE($7, i.notifications_enabled))),
        resolution = CASE WHEN $11::text IS NOT NULL THEN (i.resolution - 'pendingStatus') || jsonb_build_object('confirmedBy', $12::text, 'confirmedAt', $13::text)
            WHEN ${awaitingReview} THEN $10::jsonb || jsonb_build_object('pendingStatus', $5::text)
            WHEN $10::jsonb IS NOT NULL THEN $10::jsonb WHEN $5::text IN ('open', 'in_progress') THEN NULL ELSE i.resolution END
        FROM agent_automations a LEFT JOIN organizations o ON o.id = a.organization_id WHERE a.id = i.automation_id
        AND ${automationWriteScope('a', '$1', '$2')}
        AND (a.organization_id IS NOT DISTINCT FROM $3::text) AND i.id = (SELECT COALESCE(merged_into,id) FROM monitoring_issues WHERE id::text=$4)
        AND ($11::text IS NULL OR (i.resolution->>'id' = $11 AND i.resolution->>'type' IN ('ai', 'automation')
            AND i.resolution->>'confirmedAt' IS NULL AND i.resolution->>'pendingStatus' IN ('resolved', 'closed')))
        RETURNING i.id`, [includeAll, id, organizationId, caseId.slice(3), body.status ?? null, body.severity ?? null, body.notificationsEnabled ?? null, JSON.stringify(comment), metadata, resolution, body.confirmResolutionId ?? null, actor, at])
    if (!result.rows.length) return res.status(body.confirmResolutionId ? 409 : 404).send({ error: body.confirmResolutionId ? 'Resolution changed, was already confirmed, or is unavailable. Refresh the case before reviewing it.' : 'Case not found.' })
    return res.send({ ok: true })
}

export async function mergeMonitoringCasesHandler(req: FastifyRequest<{ Querystring: { organizationId?: string, tenantId?: string }, Body: { targetId?: unknown, sourceIds?: unknown } }>, res: FastifyReply) {
    const { valid, id: viewerId, authenticatedId } = await tokenWrapper(req, res)
    if (!valid || !viewerId) return res.status(401).send({ error: 'Unauthorized.' })
    const includeAll = (await hasHanasandInternalRouteAccess(req)).valid
    const organizationId = req.query.organizationId || null
    if (req.query.tenantId && req.query.tenantId !== (organizationId || viewerId)) return res.status(403).send({ error: 'Invalid case scope.' })
    const body = req.body
    const isCaseId = (value: unknown): value is string => typeof value === 'string'
        && /^HA-[1-9]\d*$/.test(value) && BigInt(value.slice(3)) <= 9223372036854775807n
    if (!body || typeof body !== 'object' || Array.isArray(body)
        || Object.keys(body).length !== 2 || !Object.hasOwn(body, 'targetId') || !Object.hasOwn(body, 'sourceIds')
        || !isCaseId(body.targetId)
        || !Array.isArray(body.sourceIds) || body.sourceIds.length < 1 || body.sourceIds.length > 49
        || body.sourceIds.some((value: unknown) => !isCaseId(value) || value === body.targetId)
        || new Set(body.sourceIds).size !== body.sourceIds.length) {
        return res.status(400).send({ error: 'Choose one target case and 1–49 other health-check cases to merge.' })
    }
    const result = await mergeMonitoringCaseSet({
        targetId: body.targetId.slice(3), sourceIds: body.sourceIds.map((value: string) => value.slice(3)),
        includeAll, viewerId, organizationId, actor: authenticatedId || viewerId,
        actorType: (req as FastifyRequest & { apiKeyAuth?: unknown }).apiKeyAuth ? 'automation' : 'human',
    })
    if (!result) return res.status(404).send({ error: 'One or more cases could not be found or managed.' })
    if ('error' in result) return res.status(409).send({ error: result.error })
    return res.send({ ok: true, ...result })
}
