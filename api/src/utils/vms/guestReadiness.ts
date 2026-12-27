import config from '#constants'
import run from '#db'
import { runSshCommand, targetFor } from '#utils/hostSshTransport.ts'

// Only called under the VM lifecycle lock after checking current management access.
export async function lookupExecutable(name: string, executable: string) {
    const { rows } = await run(`
        SELECT c.executables ? $2 AS present, c.inventory_at, c.power
        FROM vm_catalog c JOIN vms v ON v.name=c.name AND v.created_at=c.vm_created_at
        JOIN vm_details d ON d.name=c.name AND d.volatile_uuid=c.instance_uuid
        WHERE c.name=$1 AND c.executables IS NOT NULL AND v.deleted_at IS NULL
          AND c.observed_at > now()-interval '3 minutes'
          AND (c.power='stopped' OR (c.power='running' AND c.inventory_at>now()-interval '3 minutes'))
    `, [name, executable])
    const row = rows[0]
    if (!row) return
    const output = JSON.stringify({ executable, foundInSystemPaths: row.present,
        inventoryAt: row.inventory_at, powerAtObservation: row.power })
    return { ok: true, output, exitCode: 0, truncated: false, timedOut: false }
}

export async function wakeForGuest(name: string, executable?: string) {
    if (executable && !/^[a-z0-9][a-z0-9._+-]{0,95}$/i.test(executable)) return 'Invalid executable name.'
    if (config.vm_host_id !== 'inspur' || config.lxd_project) return
    const { getLocalLxdInstance, startExistingVm } = await import('./lxd.ts')
    const { physicalName } = await import('./nginxInstances.ts')
    const instance = await getLocalLxdInstance(name)
    const argon = instance.config?.['user.hanasand.desktop'] === 'argon'
    if (argon && !executable) return 'PureDarwin supports inventory checks and the graphical console. A Linux shell is unavailable.'
    const stopped = instance.status?.toLowerCase() === 'stopped'
    if (!stopped && !argon) return
    const physical = await physicalName(name)
    const uid = instance.config?.['volatile.uuid']
    if (!uid || !/^[a-f0-9-]{36}$/.test(uid) || !/^[a-z0-9][a-z0-9.-]{0,62}$/i.test(physical)) return 'Guest identity could not be verified.'
    if (stopped) await startExistingVm(name, instance)
    const probe = argon
        ? `python3 -c 'import time,json; r=json.load(open("/run/hanasand-argon/${uid}")); print("present" if "${executable}" in r["exe"] else "missing") if abs(time.time()-r["timestamp"])<120 else exit(1)'`
        : `lxc exec --mode non-interactive ${physical} -- true`
    try {
        const answer = await runSshCommand(targetFor('inspur'),
            'timeout 40 sh -s', `until ${probe} 2>/dev/null; do sleep 1; done; echo ready\n`,
            { timeoutMs: 43000, maxOutputBytes: 256 })
        if (!answer.includes('ready')) return 'The guest agent is still starting.'
        if (argon) return { found: answer.startsWith('present') }
    } catch { return 'The guest agent is still starting.' }
}
