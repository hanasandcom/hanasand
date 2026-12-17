import type { FastifyReply, FastifyRequest } from 'fastify'
import tokenWrapper from '#utils/auth/tokenWrapper.ts'
import hasHanasandInternalRouteAccess from '#utils/auth/organizationPageAccess.ts'
import sanitize from '#utils/sanitize.ts'
import { hasVmAccess } from '#utils/vms/access.ts'
import { vmLifecycleLock } from '#utils/vms/lifecycleLock.ts'
import { internalHostFetch } from '#utils/vms/hostTransport.ts'
import { invalidateLiveVmStatus } from '#utils/vms/status.ts'
import { recordSystemEvent } from '#utils/systemEvent.ts'
import run from '#db'

const batchConcurrency = 8
type Action = 'stop' | 'restart'
type InternalPayload = { error?: string, stderr?: string, message?: string, status?: string }

export default async function batchVmAction(req: FastifyRequest, res: FastifyReply) {
    const { valid, id: userId } = await tokenWrapper(req, res)
    if (!valid || !userId) return res.status(401).send({ error: 'Unauthorized.' })
    const { valid: isAdmin } = await hasHanasandInternalRouteAccess(req)
    const body = req.body as { vms?: unknown, action?: unknown } | undefined
    const action = body?.action
    if (action !== 'stop' && action !== 'restart') return res.status(400).send({ error: 'Action must be stop or restart.' })
    if (!Array.isArray(body?.vms) || body.vms.length === 0) {
        return res.status(400).send({ error: 'Select at least one virtual machine.' })
    }

    const names = body.vms.map(name => typeof name === 'string' ? sanitize(name) : '').filter(Boolean)
    if (names.length !== body.vms.length || names.some(name => !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,62}$/.test(name))) {
        return res.status(400).send({ error: 'One or more VM names are invalid.' })
    }
    const uniqueNames = [...new Map(names.map(name => [name.toLowerCase(), name])).values()]
    const results = await runWithConcurrency(uniqueNames, batchConcurrency, name => executeAction(req, name, action, userId, isAdmin))
    const failed = results.filter(result => !result.ok).length
    return res.status(failed === results.length ? 502 : failed ? 207 : 200).send({
        action,
        results,
        succeeded: results.length - failed,
        failed,
    })
}

async function runWithConcurrency<T, R>(items: T[], concurrency: number, execute: (item: T) => Promise<R>): Promise<R[]> {
    const results = new Array<R>(items.length)
    let nextIndex = 0
    const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
        while (true) {
            const index = nextIndex++
            if (index >= items.length) return
            results[index] = await execute(items[index])
        }
    })
    await Promise.all(workers)
    return results
}

async function executeAction(req: FastifyRequest, id: string, action: Action, userId: string, isAdmin: boolean) {
    try {
        return await vmLifecycleLock(id, async () => {
            const result = await run(`
                SELECT name, primary_host, deleted_at
                FROM vms
                WHERE LOWER(name) = LOWER($1)
                LIMIT 1
            `, [id])
            const vm = result.rows[0] as { name: string, primary_host: string, deleted_at: string | null } | undefined
            if (!vm) return { name: id, ok: false, status: 404, message: `Virtual machine ${id} was not found.` }
            if (!isAdmin && !await hasVmAccess(vm.name, userId, true)) {
                return { name: vm.name, ok: false, status: 403, message: 'You do not have access to manage this virtual machine.' }
            }
            if (vm.deleted_at) return { name: vm.name, ok: false, status: 409, message: 'This VM is scheduled for deletion. Restore it before starting.' }

            const internalRes = await internalHostFetch(vm.primary_host, `/vms/internal/${encodeURIComponent(vm.name)}/${action}`, {
                method: 'POST',
                headers: { 'User-Agent': 'hanasand_internal' },
            })
            const text = await internalRes.text()
            const payload = parsePayload(text)
            if (!internalRes.ok) {
                const detail = typeof payload.error === 'string' ? payload.error : typeof payload.stderr === 'string' ? payload.stderr : 'No details returned.'
                return { name: vm.name, ok: false, status: internalRes.status, message: `Unable to ${action} virtual machine ${vm.name}: ${detail}` }
            }

            const nextStatus = action === 'stop' ? 'stopped' : 'running'
            invalidateLiveVmStatus(vm.name)
            await run(`UPDATE vm_details SET status = $2, volatile_last_state_power = UPPER($2), last_checked = NOW() WHERE name = $1`, [vm.name, nextStatus]).catch(error => {
                req.log.warn({ err: error, id: vm.name, action }, 'Unable to update cached VM status after action.')
            })
            await run(`UPDATE vms SET powered_off_at = CASE WHEN $2 = 'stopped' THEN COALESCE(powered_off_at, NOW()) ELSE NULL END WHERE name = $1`, [vm.name, nextStatus]).catch(error => {
                req.log.warn({ err: error, id: vm.name, action }, 'Unable to update VM power-off time after action.')
            })
            await recordSystemEvent(req, { actionType: `vm.${action}`, actorId: userId, targetType: 'vm', targetId: vm.name, context: { status: nextStatus, execution: 'internal_vm_api', batch: true } })
            return { name: vm.name, ok: true, status: internalRes.status, message: payload.message || payload.status || `${action} completed for ${vm.name}.` }
        })
    } catch (error) {
        req.log.warn({ err: error, id, action }, 'Unable to perform VM action in batch.')
        return { name: id, ok: false, status: /timeout|timed out/i.test(error instanceof Error ? error.message : '') ? 504 : 502,
            message: error instanceof Error && /timeout|timed out/i.test(error.message)
                ? `The ${action} request timed out. The VM may still be processing it; check its status before trying again.`
                : `Unable to ${action} virtual machine ${id}.` }
    }
}

function parsePayload(text: string): InternalPayload {
    if (!text) return {}
    try { return JSON.parse(text) as InternalPayload }
    catch { return { error: text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() || 'Internal VM API returned an unreadable response.' } }
}
