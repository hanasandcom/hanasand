import { vmLifecycleLock } from '#utils/vms/lifecycleLock.ts'
import type { FastifyReply, FastifyRequest } from 'fastify'
import run from '#db'
import config from '#constants'
import hasVmPortRouteToken from '#utils/auth/vmPortRouteToken.ts'
import { canUseLocalLxd, getLocalLxdInstance, startExistingVm } from '#utils/vms/lxd.ts'

export async function wakeWebsite(req: FastifyRequest, reply: FastifyReply) {
    const body = req.body as { hostname?: string, route?: string }
    if (!hasVmPortRouteToken(req) || !await canUseLocalLxd() || !/^\d{1,18}$/.test(body?.route || '')
        || !/^[a-z0-9-]{1,40}\.hanasand\.com$/.test(body?.hostname || '')) return reply.code(404).send()
    const values = [String(body.route), String(body.hostname), config.vm_host_id]
    const route = `FROM vm_public_ports p JOIN vms v ON v.name=p.vm_name
        WHERE p.id=$1 AND lower(p.name)||'.hanasand.com'=$2 AND v.primary_host=$3 AND v.deleted_at IS NULL AND v.delete_after IS NULL
            AND p.route_type='http' AND p.wake_on_visit AND v.owner=p.wake_owner`
    const { rows } = await run(`SELECT v.name, v.last_web_wake > now()-interval '90 seconds' AS recent ${route}`, values)
    const vm = rows[0]
    if (!vm) return reply.code(404).send()
    const instance = await getLocalLxdInstance(vm.name)
    if (instance.status === 'Running') return { state: vm.recent ? 'connecting' : 'unavailable' }
    if (instance.status !== 'Stopped' || instance.config?.['user.hanasand.delete_after']) return { state: 'unavailable' }
    if (vm.recent) return { state: 'starting' }
    const claimed = await run(`UPDATE vms SET last_web_wake=now()
        WHERE name=$4 AND name=(SELECT v.name ${route}) AND deleted_at IS NULL
        AND (last_web_wake IS NULL OR last_web_wake<=now()-interval '90 seconds')`, [...values, vm.name])
    if (claimed.rowCount) {
        void vmLifecycleLock(vm.name, async () => {
            const current = await run(`SELECT v.name ${route} AND v.name=$4`, [...values, vm.name])
            if (!current.rows.length) return
            const guest = await getLocalLxdInstance(vm.name)
            if (guest.status === 'Stopped' && !guest.config?.['user.hanasand.delete_after']) await startExistingVm(vm.name, guest)
        }).catch(() => req.log.warn('Website wake failed'))
    }
    return { state: 'starting' }
}
