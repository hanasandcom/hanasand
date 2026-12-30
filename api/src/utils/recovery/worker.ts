import { queryOnce } from '#db'
import config from '#constants'
import { vmLifecycleLock } from '../vms/lifecycleLock.ts'
import { requestAiCompletion } from '../ai/client.ts'
import { decision, eligible, modelInput } from './policy.ts'
import { ownedTarget, report, type Recovery } from './store.ts'
import { inspect } from './inspect.ts'

async function evaluate(row: Recovery) {
    const target = await ownedTarget(row.deployment, row.owner_id)
    if (!target || target.vm !== row.vm) return report(row, 'Deployment or access changed. Review required.', 0, true)
    const { sample } = await inspect(row.vm, target.service, target.port, row.uuid)
    if (sample.id !== row.container) return report(row, 'Container changed. Review required.', 0, true)
    const failures = sample.state === 'unhealthy' ? row.failures + 1 : 0
    if (sample.state === 'healthy') return report(row, 'Healthy', 0)
    if (row.outcome === 'Restart requested' || row.outcome === 'Checking after restart') {
        if (sample.state === 'starting' && Date.now() - Number(new Date(row.last_restart!)) < 300000) {
            return report(row, 'Checking after restart', 0)
        }
        return report(row, 'Recovery unverified. Automation paused.', 0, true)
    }
    if (!eligible(sample, row.container, failures)) return report(row, 'Observing health checks', failures)
    if (row.restarts >= 3) return report(row, 'Restart budget exhausted', 0, true)
    if (row.last_restart && Date.now() - Number(new Date(row.last_restart)) < 3600000) {
        return report(row, 'Cooldown', failures)
    }
    let answer: string
    try { answer = await requestAiCompletion(modelInput(sample, failures), 20000, 100) }
    catch { return report(row, 'Model unavailable. Held for review.', failures, false, 15) }
    if (decision(answer) !== 'restart') return report(row, 'AI held the restart', failures, false, 15)

    await vmLifecycleLock(row.vm, async () => {
        const current = await ownedTarget(row.deployment, row.owner_id)
        if (current?.vm !== row.vm || current.service !== target.service || current.port !== target.port) {
            return report(row, 'Deployment changed. Review required.', 0, true)
        }
        // Commit the budget before execution. Never replay a command on uncertain results.
        const reserved = await queryOnce(`UPDATE service_recovery SET last_restart=now(), restarts=restarts+1,
            failures=0, outcome='Restart requested', next_check=now()+interval '2 minutes',
            history=jsonb_build_array(jsonb_build_object('at',now(),'event','AI restart requested')) || (history - 9)
            WHERE deployment=$1 AND revision=$2 AND enabled AND expires>now() AND restarts<3
            AND (last_restart IS NULL OR last_restart<=now()-interval '1 hour') RETURNING deployment`,
        [row.deployment, row.revision])
        if (!reserved.rows.length) return
        await inspect(row.vm, target.service, target.port, row.uuid, row.container)
        await report(row, 'Checking after restart', 0)
    })
}

export async function checkNext() {
    const row = (await queryOnce(`UPDATE service_recovery SET next_check=now()+interval '4 minutes'
        WHERE deployment=(SELECT r.deployment FROM service_recovery r JOIN vms v ON v.name=r.vm
        WHERE r.enabled AND r.expires>now() AND r.next_check<=now() AND lower(v.primary_host)=lower($1)
        ORDER BY r.next_check LIMIT 1 FOR UPDATE OF r SKIP LOCKED) RETURNING *`, [config.vm_host_id])).rows[0] as Recovery | undefined
    if (!row) return false
    try { await evaluate(row) }
    catch { await report(row, 'Could not verify the target. Automation paused.', 0, true) }
    return true
}

export function startRecovery() {
    let busy = false
    const timer = setInterval(async () => {
        if (busy) return
        busy = true
        try { await checkNext() }
        catch { console.error('Service recovery queue unavailable') }
        finally { busy = false }
    }, 10000)
    return () => clearInterval(timer)
}
