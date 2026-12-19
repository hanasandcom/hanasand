import type { FastifyReply, FastifyRequest } from 'fastify'
import run from '#db'
import { requestedContentOrganization, contentOrganizationAccess } from '#utils/contentOrganization.ts'
import { vmViewer } from '#utils/vms/access.ts'
import { widgetDiagnostics, type WidgetVm } from '#utils/vms/widgetDiagnostics.ts'

export default async function getWidgetDiagnostics(req: FastifyRequest, res: FastifyReply) {
    res.header('Cache-Control', 'private, no-store')
    const viewer = await vmViewer(req, res)
    if (!viewer) return
    const organizationId = requestedContentOrganization(req)
    if (organizationId && !await contentOrganizationAccess(organizationId, viewer.id)) {
        return res.status(403).send({ error: 'Workspace access required.' })
    }
    if (process.env.VM_HOST_ID === 'staging-disabled' || process.env.LXD_PROJECT) {
        return res.status(503).send({ error: 'VM diagnostic probes are disabled in this environment.' })
    }
    const result = await run(`
        SELECT COALESCE(d.name, v.name) AS name, v.primary_host, v.created_at::text AS created, v.owner
        FROM vms v LEFT JOIN vm_details d ON LOWER(d.name) = LOWER(v.name)
        WHERE v.organization_id IS NOT DISTINCT FROM $1::text
          AND v.deleted_at IS NULL AND v.delete_after IS NULL
          AND vm_user_has_access(v.name, $2) AND ($3::boolean OR vm_user_can_manage(v.name, $2))
        ORDER BY v.name LIMIT 513
    `, [organizationId, viewer.id, viewer.admin])
    const rows = result.rows as WidgetVm[]
    const scan = widgetDiagnostics(rows.slice(0, 512), organizationId)
    if (!scan) return res.status(503).header('Retry-After', '60').send({ error: 'VM diagnostics are busy.' })
    const report = await scan
    return res.send({ ...report, partial: report.partial || rows.length > 512 })
}
