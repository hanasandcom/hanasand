import type { FastifyReply, FastifyRequest } from 'fastify'
import run from '#db'
import { recoveryReadOnly } from '#utils/recovery.ts'
import { hasHanasandInternalPageAccess, hasHanasandInternalRouteAccess } from '#utils/auth/organizationPageAccess.ts'
import tokenWrapper from '#utils/auth/tokenWrapper.ts'
import { recordSystemEvent } from '#utils/systemEvent.ts'
import { hostConsoleNames, inspectHost } from '#utils/hostSsh.ts'
import { runSshCommand, targetFor } from '#utils/hostSshTransport.ts'
import { withLiveVmStatuses } from '#utils/vms/status.ts'

type HostName = typeof hostConsoleNames[number]
type PowerAction = 'poweroff' | 'reboot'
const hostLabels: Record<HostName, string> = { inspur: 'Inspur', ovh: 'OVH' }
const primaryHost: Record<HostName, string> = { inspur: 'inspur', ovh: 'ovhcloud' }
const powerCommands: Record<PowerAction, string> = {
    poweroff: 'poweroff',
    reboot: 'reboot',
}

function hostName(value: unknown): value is HostName {
    return typeof value === 'string' && hostConsoleNames.includes(value as HostName)
}

function validCount(value: unknown) {
    return Number.isInteger(value) && Number(value) >= 0
}

async function hostImpact(name: HostName) {
    const result = await run(`
        SELECT name, primary_host, deleted_at
        FROM vms
        WHERE LOWER(COALESCE(primary_host, $1)) = $1
          AND deleted_at IS NULL
        ORDER BY name ASC
    `, [primaryHost[name]])
    const checked = await withLiveVmStatuses(result.rows)
    const running = checked.filter(vm => ['RUNNING', 'FROZEN'].includes(String(vm.status).toUpperCase())).length
    const verified = checked.filter(vm => ['RUNNING', 'FROZEN', 'STOPPED'].includes(String(vm.status).toUpperCase())).length
    return {
        runningVmCount: running,
        unverifiedVmCount: Math.max(0, checked.length - verified),
        checkedAt: new Date().toISOString(),
    }
}

export async function getHostDetails(req: FastifyRequest, res: FastifyReply) {
    res.header('Cache-Control', 'private, no-store')
    const auth = await tokenWrapper(req, res)
    if (!auth.valid || !auth.id || auth.impersonating) return res.status(401).send({ error: 'Unauthorized.' })
    if (!(await hasHanasandInternalRouteAccess(req)).valid) return res.status(403).send({ error: 'Active Hanasand organization access is required.' })
    const { name } = req.params as { name?: unknown }
    if (!hostName(name)) return res.status(404).send({ error: 'Host not found.' })
    try {
        const [impact, host] = await Promise.all([hostImpact(name), inspectHost(name)])
        return res.send({ host: name, displayName: hostLabels[name], hostStatus: host.status, ...impact })
    } catch (error) {
        req.log.error({ err: error, host: name }, 'Unable to read host VM impact.')
        return res.status(503).send({ error: 'Host VM activity could not be verified.' })
    }
}

export async function postHostPowerAction(req: FastifyRequest, res: FastifyReply) {
    res.header('Cache-Control', 'no-store')
    const auth = await tokenWrapper(req, res)
    if (!auth.valid || !auth.id || auth.impersonating) return res.status(401).send({ error: 'Unauthorized.' })
    if (!(await hasHanasandInternalPageAccess(auth.id))) return res.status(403).send({ error: 'Active Hanasand owner, admin, or editor access is required.' })
    if (recoveryReadOnly()) return res.status(503).send({ error: 'Host power controls are paused during recovery.' })
    const { name } = req.params as { name?: unknown }
    if (!hostName(name)) return res.status(404).send({ error: 'Host not found.' })
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body as Record<string, unknown> : {}
    const action = body.action
    if (action !== 'poweroff' && action !== 'reboot') return res.status(400).send({ error: 'Choose power off or reboot.' })
    if (typeof body.confirmation !== 'string' || body.confirmation.trim().toLocaleLowerCase() !== hostLabels[name].toLocaleLowerCase()) {
        return res.status(400).send({ error: 'Enter the exact host name to confirm this action.' })
    }
    if (!validCount(body.runningVmCount) || !validCount(body.unverifiedVmCount)) return res.status(400).send({ error: 'Refresh the host activity count before continuing.' })

    const impact = await hostImpact(name).catch(() => null)
    if (!impact) return res.status(503).send({ error: 'Host VM activity could not be verified. No power action was sent.' })
    if (impact.runningVmCount !== body.runningVmCount || impact.unverifiedVmCount !== body.unverifiedVmCount) {
        return res.status(409).send({ error: 'VM activity changed. Review the updated count before continuing.', ...impact })
    }

    const requestedAt = new Date().toISOString()
    const command = `nohup sh -c 'sleep 1; exec sudo -n systemctl ${powerCommands[action]}' >/dev/null 2>&1 </dev/null &`
    try {
        await runSshCommand(targetFor(name), 'sudo -n true', '', { timeoutMs: 8_000, maxOutputBytes: 1024 })
        await runSshCommand(targetFor(name), command, '', { timeoutMs: 8_000, maxOutputBytes: 1024 })
        req.log.warn({ host: name, action, actorId: auth.id, runningVmCount: impact.runningVmCount, unverifiedVmCount: impact.unverifiedVmCount }, 'Host power action was dispatched over SSH.')
        await recordSystemEvent(req, {
            actionType: `host.${action}.requested`, actorId: auth.id, targetType: 'host', targetId: name,
            severity: 'critical', outcome: 'success', context: { action, runningVmCount: impact.runningVmCount, unverifiedVmCount: impact.unverifiedVmCount, execution: 'ssh_systemctl' },
        }).catch(error => req.log.error({ err: error, host: name, action, actorId: auth.id }, 'Host power action audit record could not be saved.'))
        return res.status(202).send({ status: 'requested', host: name, displayName: hostLabels[name], action, requestedAt, ...impact })
    } catch (error) {
        req.log.error({ err: error, host: name, action, actorId: auth.id }, 'Host power action could not be confirmed over SSH.')
        await recordSystemEvent(req, {
            actionType: `host.${action}.requested`, actorId: auth.id, targetType: 'host', targetId: name,
            severity: 'critical', outcome: 'failed', context: { action, runningVmCount: impact.runningVmCount, unverifiedVmCount: impact.unverifiedVmCount, execution: 'ssh_systemctl' },
        }).catch(auditError => req.log.error({ err: auditError, host: name, action, actorId: auth.id }, 'Failed host power action audit record could not be saved.'))
        return res.status(502).send({ error: 'The host power request could not be confirmed. Refresh the host status before trying again.', status: 'unknown' })
    }
}
