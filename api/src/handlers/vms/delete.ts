import { isPreviewName, verifyOwnedPreview } from './preview.ts'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { vmViewer } from '#utils/vms/access.ts'
import { recordSystemEvent } from '#utils/systemEvent.ts'
import { restoreVm, scheduleVmDeletion } from '#utils/vms/deletion.ts'
import { sessionNetwork } from '#utils/auth/sessionNetwork.ts'
import { sendSystemMail } from '#utils/mail/system.ts'
import { vmDeletionNotificationRecipients, vmDeletionScheduledMail } from '#utils/vms/deletionMail.ts'

export default async function deleteVM(req: FastifyRequest, res: FastifyReply) { return changeDeletion(req, res, false) }
export async function restoreVM(req: FastifyRequest, res: FastifyReply) { return changeDeletion(req, res, true) }

async function changeDeletion(req: FastifyRequest, res: FastifyReply, restore: boolean) {
    const viewer = await vmViewer(req, res)
    if (!viewer) return
    const { id } = req.params as { id: string }
    const preview = !restore && isPreviewName(id) && (req.body as { preview?: boolean } | undefined)?.preview === true
    if (!viewer.admin && !preview) return res.status(403).send({ error: 'Only an administrator can delete or restore VMs.' })
    if (!id) return res.status(400).send({ error: 'Missing VM name.' })
    try {
        const result = restore ? await restoreVm(id) : await scheduleVmDeletion(id, (req.body as { confirmation?: string } | undefined)?.confirmation,
            preview ? ()=>verifyOwnedPreview(id, viewer.id) : undefined)
        const { deletion_notification_pending: notifyResponsibleUsers, ...vm } = result
        const removed = !restore && vm.deletion_restore?.instanceMissing
        const actionType = restore ? 'vm.restored' : removed ? 'vm.deleted' : 'vm.deletion_scheduled'
        await recordSystemEvent(req, { actionType, actorId: viewer.id, targetType: 'vm', targetId: id,
            context: removed ? { instanceMissing: true } : { deleteAfter: vm.delete_after } })
        const notificationWarning = !restore && notifyResponsibleUsers ? await notifyDeletion(req, result, viewer.id) : undefined
        const message = restore
            ? 'VM restored.'
            : removed
                ? 'Missing VM record deleted.'
                : 'VM stopped. You can restore it for 14 days.'
        return res.send({ message: `${message}${notificationWarning || ''}`, vm: removed ? null : vm })
    } catch (error) {
        req.log.error({ err: error, id }, 'Unable to change VM deletion state.')
        const status = error && typeof error === 'object' && 'statusCode' in error ? Number(error.statusCode) : 503
        return res.status(status).send({ error: error instanceof Error ? error.message : 'Unable to update the VM. Try again.' })
    }
}

export async function notifyDeletion(req: FastifyRequest, vm: Awaited<ReturnType<typeof scheduleVmDeletion>>, actorId: string) {
    let notificationWarning: string | undefined
    if (vm.deletion_notification_pending) {
        try {
            const recipients = await vmDeletionNotificationRecipients(vm.owner, vm.organization_id)
            if (!recipients.length) throw new Error('No active VM owner or organization administrator has an email address.')
            const network = await sessionNetwork(req.ip)
            const location = network.network
            const message = vmDeletionScheduledMail({
                vmName: vm.name,
                actorId: actorId,
                scheduledAt: new Date(vm.deleted_at).toISOString(),
                deleteAfter: new Date(vm.delete_after).toISOString(),
                ip: network.ip || network.private_ip || null,
                city: location?.city || null,
                region: location?.region || null,
                country: location?.country || null,
            })
            const deliveries = await Promise.allSettled(recipients.map(recipient => sendSystemMail({ to: recipient.email, ...message })))
            const failedCount = deliveries.filter(delivery => delivery.status === 'rejected').length
            if (failedCount) throw new Error(`Email delivery failed for ${failedCount} of ${recipients.length} VM deletion recipients.`)
        } catch (error) {
            notificationWarning = ' The responsible user or organization administrators could not be emailed.'
            req.log.error({ err: error, id: vm.name }, 'Unable to send VM deletion notification.')
        }
    }
    return notificationWarning
}
