import config from '#constants'
import run from '#db'
import { getLocalLxdInstance, lxdRequest, waitForLxdOperation } from './lxd.ts'
import { scalingInstance } from './autoscalePolicy.ts'

export async function scalingAccess(name: string, actor: string, organization: string | null) {
    const result = await run(`
        SELECT owner, primary_host, failover_enabled FROM vms
        WHERE name = $1 AND deleted_at IS NULL AND delete_after IS NULL
          AND organization_id IS NOT DISTINCT FROM $3::text
          AND (organization_id IS NOT NULL OR owner = $2)
          AND vm_user_can_manage(name, $2)
    `, [name, actor, organization])
    return result.rows[0] as {owner: string, primary_host: string, failover_enabled: boolean} | undefined
}

export const scalingHost = config.vm_host_id
export function localScalingAvailable() {
    return Boolean(scalingHost && scalingHost !== 'staging-disabled' && !config.lxd_project)
}

export async function inspectScalingVm(name: string) {
    const vm = await getLocalLxdInstance(name)
    const state = scalingInstance(vm)
    return state ? { ...state, etag: vm.etag! } : null
}

export async function adjustCpu(name: string, etag: string, identity: string, count: number) {
    const result = await lxdRequest('/1.0/instances/' + encodeURIComponent(name), {
        method: 'PATCH', ifMatch: etag, timeout: 15000, body: { config: { 'limits.cpu': String(count) } },
    })
    await waitForLxdOperation(result.operation, 45)
    const updated = await inspectScalingVm(name)
    if (updated?.identity !== identity || updated.count !== count || !updated.running) {
        throw new Error('Could not verify the running CPU allocation.')
    }
    await run('UPDATE vm_details SET limits_cpu = $2 WHERE name = $1 AND volatile_uuid = $3',
        [name, String(count), JSON.parse(identity)[0]])
}
