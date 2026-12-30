import run from '#db'
import { vmLifecycleLock } from './lifecycleLock.ts'
import { adjustCpu, inspectScalingVm, localScalingAvailable, scalingAccess, scalingHost } from './autoscaleHost.ts'
import { scalingDecision } from './autoscalePolicy.ts'

const due = 'enabled AND host=$1 AND (checked_at IS NULL OR checked_at < now()-interval \'50 seconds\')'

async function evaluate(name: string) {
    const policy = (await run('SELECT * FROM vm_cpu_autoscaling WHERE ' + due + ' AND name=$2', [scalingHost, name])).rows[0]
    if (!policy) return
    async function record(note: string, pause = false) {
        await run('UPDATE vm_cpu_autoscaling SET checked_at=now(), note=$2, enabled=$3 WHERE name=$1',
            [name, note, !pause])
    }
    const vm = await scalingAccess(name, policy.actor, policy.organization_id)
    if (!vm || vm.owner !== policy.vm_owner || vm.primary_host !== scalingHost || vm.failover_enabled) {
        return record('Paused because access or host settings changed.', true)
    }
    if (policy.changed_at && Date.now() - policy.changed_at.getTime() < 900000) {
        return record('Cooling down after a CPU adjustment.')
    }
    const live = await inspectScalingVm(name).catch(() => null)
    if (!live || live.identity !== policy.identity || live.count < policy.minimum || live.count > policy.maximum) {
        return record('Paused because the machine or allocation could not be verified.', true)
    }
    if (!live.running) return record('Waiting for the machine to run.')
    const samples = await run(`
        SELECT created_at, cpu_usage_percent, cpu_cores, power_state FROM vm_metrics
        WHERE name=$1 ORDER BY created_at DESC LIMIT 5
    `, [name])
    const since = Math.max(live.boot, policy.enabled_at.getTime(), policy.changed_at?.getTime() || 0)
    const target = scalingDecision(policy, live.count, samples.rows, Date.now(), since)
    if (target === null) return record('Waiting for five recent running readings.')
    if (target === live.count) return record('Within target usage or at a CPU limit.')
    // Reserve the cooldown before touching the host, including on a worker crash.
    const reserved = await run(`
        UPDATE vm_cpu_autoscaling p SET changed_at=now(), checked_at=now(), last_action=$2,
          enabled=false, note='Adjustment pending verification.'
        FROM vms v WHERE p.name=$1 AND p.enabled AND v.name=p.name AND v.primary_host=p.host
          AND v.owner=p.vm_owner AND v.organization_id IS NOT DISTINCT FROM p.organization_id
          AND NOT v.failover_enabled AND v.deleted_at IS NULL AND v.delete_after IS NULL
          AND vm_user_can_manage(v.name,p.actor)
          AND (p.changed_at IS NULL OR p.changed_at < now()-interval '15 minutes')
        RETURNING p.name
    `, [name, live.count + ' → ' + target + ' vCPU requested'])
    if (!reserved.rowCount) return
    try {
        await adjustCpu(name, live.etag, live.identity, target)
    } catch {
        return record('Paused. Check the live allocation before enabling again.', true)
    }
    await run('UPDATE vm_cpu_autoscaling SET enabled=true, last_action=$2, note=\'Live adjustment verified.\' WHERE name=$1',
        [name, live.count + ' → ' + target + ' vCPU'])
}

export function startAutoscaling() {
    let busy = false
    let stopped = false
    async function tick() {
        if (busy || stopped || !localScalingAvailable()) return
        busy = true
        try {
            const rows = await run('SELECT name FROM vm_cpu_autoscaling WHERE ' + due
                + ' ORDER BY checked_at NULLS FIRST LIMIT 40', [scalingHost])
            for (const { name } of rows.rows) {
                if (stopped) break
                try {
                    await vmLifecycleLock(name, () => stopped ? Promise.resolve() : evaluate(name))
                } catch {
                    console.error('VM autoscaling evaluation failed', name)
                }
            }
        } catch {
            console.error('VM autoscaling sweep failed')
        } finally {
            busy = false
        }
    }
    const timer = setInterval(tick, 60000)
    timer.unref()
    return () => {
        stopped = true
        clearInterval(timer)
    }
}
