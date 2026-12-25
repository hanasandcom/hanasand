import type { FastifyReply, FastifyRequest } from 'fastify'
import { requestedContentOrganization } from '#utils/contentOrganization.ts'
import { requireVmAccess } from '#utils/vms/access.ts'
import { renameVm } from '#utils/vms/agentRename.ts'

export default async function putDisplayName(req: FastifyRequest, res: FastifyReply) {
    const { id } = req.params as { id: string }
    const viewer = await requireVmAccess(req, res, id, false, true)
    if (!viewer) return
    const displayName = (req.body as { displayName?: unknown } | null)?.displayName
    return renameVm(req, res, viewer.id, viewer.name, displayName, {
        execution: 'vm_api', organizationId: requestedContentOrganization(req),
    })
}
