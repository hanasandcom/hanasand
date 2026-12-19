import { getLocalLxdInstance, lxdRequest, waitForLxdOperation } from './lxd.ts'

// The caller has authorized management and checked this VM's host assignment.
// Read instance metadata only. A frozen guest cannot answer agent requests.
export async function pauseOrResumeVm(name: string, action: 'pause' | 'resume', owner: string) {
    const pausing = action === 'pause'
    if (pausing && (!owner || owner.toLowerCase() === 'anonymous')) {
        return Response.json({ error: 'Anonymous VMs can be stopped but cannot be paused.' }, { status: 409 })
    }
    const instance = await getLocalLxdInstance(name)
    if (instance.config?.['user.hanasand.delete_after']) {
        return Response.json({ error: 'Restore the VM before changing its power state.' }, { status: 409 })
    }
    const current = instance.status?.toLowerCase()
    const target = pausing ? 'frozen' : 'running'
    if (current !== target) {
        if (current !== (pausing ? 'running' : 'frozen')) {
            const error = pausing ? 'Only running VMs can be paused.' : 'Only paused VMs can be resumed.'
            return Response.json({ error }, { status: 409 })
        }
        const operation = await lxdRequest(`/1.0/instances/${encodeURIComponent(name)}/state`, {
            method: 'PUT', body: { action: pausing ? 'freeze' : 'unfreeze' }, timeout: 10000,
        })
        await waitForLxdOperation(operation.operation, 15)
        if ((await getLocalLxdInstance(name)).status?.toLowerCase() !== target) {
            return Response.json({ error: 'The host did not confirm the new VM state. Refresh its status.' }, { status: 503 })
        }
    }
    return Response.json({ ok: true, name, status: target, message: `${pausing ? 'Paused' : 'Resumed'} ${name}.` })
}
