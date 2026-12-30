import { queryOnce, tryWithDatabaseAdvisoryLock } from '#db'
import config from '#constants'
import { ownedTarget } from '../recovery/store.ts'
import { execute } from '../compose/execute.ts'
import { safeTarget } from '../compose/policy.ts'
import { current, type Watch } from './store.ts'

async function check(row: Watch) {
    const owner=row.owner_id
    const keys=[owner,row.vm,row.service,row.stack,row.deployment]
    async function pause(outcome: string) {
        await queryOnce(`UPDATE compose_continuous SET checked_at=now(),outcome=$6,enabled=false
            WHERE owner_id=$1 AND vm=$2 AND service=$3 AND stack=$4 AND deployment=$5 AND enabled`,
        [...keys,outcome])
    }
    const release=await current(owner,row)
    if (!release || release.id===row.deployment) return
    const target=await ownedTarget(release.id,owner)
    if (!target || !safeTarget(target) || target.vm!==row.vm || target.service!==row.service || release.scope!==row.scope) {
        return pause('Paused · deployment source or access changed')
    }
    const before=await execute(target,owner,{action:'inspect'})
    if (before.stack!==row.stack || before.image!==row.image || !before.ready || !before.plan) {
        return pause('Paused · managed copy changed, stopped or unhealthy')
    }
    const verified=await ownedTarget(release.id,owner)
    if (!verified || verified.vm!==target.vm || verified.service!==target.service || verified.port!==target.port ||
        (await current(owner,target))?.id!==release.id) return pause('Paused · launch changed during review')
    // Durably disable before changing any container. A lost receipt cannot replay a rollout.
    const claim=await queryOnce(`UPDATE compose_continuous SET enabled=false,outcome='Updating · verification pending',
        checked_at=now(),deployment=$6,revision=$7 WHERE owner_id=$1 AND vm=$2 AND service=$3 AND stack=$4
        AND deployment=$5 AND enabled RETURNING vm`,[...keys,release.id,release.revision])
    if (!claim.rows.length) return
    let image=row.image
    let outcome='Paused · check containers and image before retrying'
    let enabled=false
    try {
        if (image===release.image) {
            outcome='Image already current'
            enabled=true
        } else {
            const result=await execute(target,owner,{action:'advance',image:release.image,previous:image,
                version:before.version,stack:row.stack})
            if (result.ready && result.stack===row.stack && result.outcome==='completed') {
                if (result.operation==='advance' && result.image===release.image) {
                    image=result.image
                    outcome='Updated and verified'
                    enabled=true
                } else if (result.operation==='rollback' && result.image===image) {
                    outcome='Paused · previous image restored and verified'
                }
            }
        }
    } finally {
        await queryOnce(`UPDATE compose_continuous SET enabled=$6,image=$7,outcome=$8,checked_at=now()
            WHERE owner_id=$1 AND vm=$2 AND service=$3 AND stack=$4 AND deployment=$5 AND NOT enabled`,
        [owner,row.vm,row.service,row.stack,release.id,enabled,image,outcome])
    }
}

export async function checkContinuous() {
    const row=(await queryOnce(`UPDATE compose_continuous SET due=now()+interval '1 minute'
        WHERE (owner_id,vm,service)=(SELECT c.owner_id,c.vm,c.service FROM compose_continuous c JOIN vms v ON v.name=c.vm
        WHERE c.enabled AND c.due<=now() AND lower(v.primary_host)=lower($1)
        ORDER BY c.due LIMIT 1 FOR UPDATE OF c SKIP LOCKED) RETURNING *`, [config.vm_host_id])).rows[0] as Watch|undefined
    if (!row) return
    await tryWithDatabaseAdvisoryLock('vm-lifecycle:'+row.vm.toLowerCase(),()=>check(row))
}

export function startContinuous() {
    let busy=false
    const timer=setInterval(async()=>{
        if (busy) return
        busy=true
        try { await checkContinuous() }
        catch { console.error('Managed Compose update could not be verified') }
        finally { busy=false }
    },5000)
    return ()=>clearInterval(timer)
}
