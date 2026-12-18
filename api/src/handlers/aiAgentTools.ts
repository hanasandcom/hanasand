import type { FastifyReply, FastifyRequest } from 'fastify'
import run from '#db'
import hasInternalToken from '#utils/auth/internalToken.ts'
import { hasHanasandInternalPageAccess } from '#utils/auth/organizationPageAccess.ts'
import { recoveryReadOnly } from '#utils/recovery.ts'
import { buildAgentTarget } from '#utils/vms/buildAgentTarget.ts'
import { agentTargetSelect, type AgentTargetVmRow } from '#utils/vms/agentTargetQuery.ts'
import { withLiveVmStatuses } from '#utils/vms/status.ts'
import { hostConsoleNames, inspectHost, runSshCommand, targetFor } from '#utils/hostSshTransport.ts'
import { hasVmAccess } from '#utils/vms/access.ts'
import { vmLifecycleLock } from '#utils/vms/lifecycleLock.ts'
import { internalHostFetch } from '#utils/vms/hostTransport.ts'
import { invalidateLiveVmStatus } from '#utils/vms/status.ts'
import { recordSystemEvent } from '#utils/systemEvent.ts'
import sanitize from '#utils/sanitize.ts'

type AgentToolAction = 'list_vms' | 'list_hosts' | 'inspect_host' | 'run_host_task' | 'power_vm' | 'list_vm_services'
type AgentToolBody = {
    actorId?: unknown
    action?: unknown
    host?: unknown
    task?: unknown
    vmName?: unknown
    vmAction?: unknown
}

// Production is served directly on port 3000; this fixed task must never
// edit the OpenResty upstream or introduce a candidate deployment target.
const redeployProductionCommand = [
    'set -eu',
    'repo=/home/hanasand/hanasand',
    'helper=/home/hanasand/ops/scripts/hanasand/frontend-upstream.py',
    'mount_format=\'{{range .Mounts}}{{if eq .Destination "/usr/local/openresty/nginx/conf.d"}}{{.Source}}{{end}}{{end}}\'',
    'upstream_dir=$(docker inspect openresty --format "$mount_format")',
    'upstream_file="$upstream_dir/hanasand-upstreams.conf"',
    'test -f "$upstream_file"',
    'test "$(python3 "$helper" get "$upstream_file" hanasand_frontend)" = 3000',
    'cd "$repo"',
    'test "$(git rev-parse --show-toplevel)" = /home/hanasand/hanasand',
    'test "$(git branch --show-current)" = main',
    'test -z "$(git status --porcelain)"',
    'git pull --ff-only origin main',
    'test -z "$(git status --porcelain)"',
    'docker compose --project-name hanasand up --build -d frontend api',
    'curl --fail --silent --show-error --max-time 15 http://127.0.0.1:3000/api/health',
    'curl --fail --silent --show-error --max-time 15 http://127.0.0.1:8082/health',
    'test "$(python3 "$helper" get "$upstream_file" hanasand_frontend)" = 3000',
].join(' && ')

export function buildAgentHostTaskCommand(task: string) {
    if (task !== 'redeploy_hanasand_production') return null
    return redeployProductionCommand
}

export default async function handleAiAgentTools(req: FastifyRequest, res: FastifyReply) {
    res.header('Cache-Control', 'no-store')
    if (!hasInternalToken(req)) return res.status(403).send({ error: 'Forbidden.' })

    const body = (req.body as AgentToolBody | undefined) || {}
    const actorId = typeof body.actorId === 'string' ? body.actorId.trim() : ''
    const action = body.action
    if (!actorId || actorId.length > 200 || !isAgentToolAction(action)) {
        return res.status(400).send({ error: 'Invalid AI agent tool request.' })
    }

    const account = await run(
        'SELECT id FROM users WHERE id = $1 AND active IS TRUE AND deletion_scheduled_at IS NULL LIMIT 1',
        [actorId]
    )
    if (!account.rows.length) return res.status(404).send({ error: 'Account not found.' })

    if (action === 'list_vms') {
        const orgEditor = await hasHanasandInternalPageAccess(actorId)
        const result = await run(`
            ${agentTargetSelect}
            WHERE vm_user_has_access(v.name, $1)
            ORDER BY v.name ASC
        `, [actorId])
        const vms = await withLiveVmStatuses(result.rows as AgentTargetVmRow[])
        const manageableResult = await run('SELECT name FROM vms WHERE vm_user_can_manage(name, $1)', [actorId])
        const manageableNames = new Set(manageableResult.rows.map((row: { name: string }) => row.name.toLowerCase()))
        return res.send({
            vms: vms.map(vm => {
                const target = buildAgentTarget({ vm, currentUserId: actorId, canManage: false })
                return {
                    id: target.id,
                    name: target.name,
                    status: target.status,
                    type: target.type,
                    architecture: target.architecture,
                    imageDescription: target.imageDescription,
                    ipv4: target.network.ipv4,
                    cpu: target.resources.cpu,
                    memory: target.resources.memory,
                    canManage: orgEditor || manageableNames.has(vm.name.toLowerCase()),
                }
            }),
        })
    }

    if (action === 'list_vm_services') {
        const rawName = typeof body.vmName === 'string' ? body.vmName : ''
        const name = sanitize(rawName)
        if (!name || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,62}$/.test(name)) return res.status(400).send({ error: 'Choose a valid VM.' })
        const access = await run('SELECT name FROM vms WHERE LOWER(name) = LOWER($1) AND vm_user_has_access(name, $2) LIMIT 1', [name, actorId])
        const vm = access.rows[0] as { name: string } | undefined
        if (!vm) return res.status(404).send({ error: 'VM not found or not available to this account.' })
        const services = await run('SELECT id, name, route_type, guest_port, public_port, created_at FROM vm_public_ports WHERE vm_name = $1 ORDER BY created_at', [vm.name])
        return res.send({ vmName: vm.name, services: services.rows.map((row: Record<string, unknown>) => ({
            id: String(row.id), name: String(row.name), type: String(row.route_type), port: Number(row.guest_port),
            ...(row.public_port == null ? {} : { publicPort: Number(row.public_port) }),
            hostname: `${String(row.name)}.hanasand.com`,
        })) })
    }

    if (action === 'power_vm') return runAgentVmPowerAction(req, res, actorId, body)

    if (!await hasHanasandInternalPageAccess(actorId)) {
        return res.status(403).send({ error: 'Active Hanasand owner or editor access is required.' })
    }

    if (action === 'list_hosts') {
        const hosts = await Promise.all(hostConsoleNames.map(inspectHost))
        return res.send({
            hosts: hosts.map(({ id, name, status, hostname, operatingSystem }) => ({
                id, name, status, hostname, operatingSystem,
            })),
        })
    }

    const host = body.host
    if (typeof host !== 'string' || !hostConsoleNames.includes(host as typeof hostConsoleNames[number])) {
        return res.status(400).send({ error: 'Choose a supported host.' })
    }

    if (action === 'inspect_host') {
        const { id, name, status, hostname, operatingSystem } = await inspectHost(host as typeof hostConsoleNames[number])
        return res.send({ host: { id, name, status, hostname, operatingSystem } })
    }

    if (recoveryReadOnly()) {
        return res.status(503).send({ error: 'Host tasks are paused during recovery.' })
    }
    if (host !== 'inspur' || typeof body.task !== 'string') {
        return res.status(400).send({ error: 'The requested host task is not supported.' })
    }
    const command = buildAgentHostTaskCommand(body.task)
    if (!command) return res.status(400).send({ error: 'The requested host task is not supported.' })

    try {
        let outputBytes = 0
        const outputLimit = 32_000
        const sendEvent = (event: Record<string, unknown>) => {
            if (req.raw.destroyed || res.raw.destroyed) return
            res.raw.write(`${JSON.stringify({
                toolTargetType: 'host',
                toolTargetId: host,
                toolTargetName: 'Inspur',
                ...event,
            })}\n`)
        }
        res.hijack()
        res.raw.writeHead(200, {
            'Cache-Control': 'no-store',
            'Content-Type': 'application/x-ndjson; charset=utf-8',
            'X-Content-Type-Options': 'nosniff',
            'X-Accel-Buffering': 'no',
        })
        sendEvent({ type: 'progress', stage: 'connecting', message: `Connecting to ${host}.` })
        const output = await runSshCommand(targetFor('inspur'), command, '', {
            timeoutMs: 600_000,
            maxOutputBytes: outputLimit,
            onOutput: chunk => {
                const remaining = outputLimit - outputBytes
                if (remaining <= 0) return
                const text = redactHostOutput(chunk).slice(0, remaining)
                outputBytes += Buffer.byteLength(text)
                sendEvent({ type: 'output', text })
            },
        })
        sendEvent({ type: 'complete', ok: true, host, task: body.task, output: redactHostOutput(output) })
    } catch (error) {
        req.log.error({ err: error, actorId, host, task: body.task }, 'AI host task failed.')
        const message = redactHostOutput(error instanceof Error ? error.message : 'Host task failed.')
        if (res.raw.headersSent) {
            res.raw.write(`${JSON.stringify({ type: 'error', error: message })}\n`)
            res.raw.end()
            return
        }
        return res.status(502).send({ error: message })
    }
    res.raw.end()
}

async function runAgentVmPowerAction(req: FastifyRequest, res: FastifyReply, actorId: string, body: AgentToolBody) {
    const rawName = typeof body.vmName === 'string' ? body.vmName : ''
    const name = sanitize(rawName)
    const action = body.vmAction
    if (!name || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,62}$/.test(name) || !['start', 'stop', 'restart'].includes(String(action))) {
        return res.status(400).send({ error: 'Choose a valid VM and start, stop, or restart action.' })
    }
    return vmLifecycleLock(name, async () => {
        const result = await run('SELECT name, primary_host, deleted_at FROM vms WHERE LOWER(name) = LOWER($1) LIMIT 1', [name])
        const vm = result.rows[0] as { name: string; primary_host: string; deleted_at: string | null } | undefined
        if (!vm) return res.status(404).send({ error: `Virtual machine ${name} was not found.` })
        const orgEditor = await hasHanasandInternalPageAccess(actorId)
        if (!orgEditor && !await hasVmAccess(vm.name, actorId, true)) return res.status(403).send({ error: 'You do not have access to manage this virtual machine.' })
        if (vm.deleted_at) return res.status(409).send({ error: 'This VM is scheduled for deletion. Restore it before starting.' })
        const response = await internalHostFetch(vm.primary_host, `/vms/internal/${encodeURIComponent(vm.name)}/${action}`, { method: 'POST', headers: { 'User-Agent': 'hanasand_internal' } })
        const text = await response.text()
        let payload: Record<string, unknown>
        try { payload = text ? JSON.parse(text) as Record<string, unknown> : {} } catch { return res.status(502).send({ error: text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() || `Unable to ${String(action)} ${vm.name}.` }) }
        if (!response.ok) return res.status(response.status).send({ error: payload.error || `Unable to ${String(action)} ${vm.name}.` })
        const expectedStatus = action === 'stop' ? 'stopped' : 'running'
        let status = 'transitioning'
        let confirmed = false
        try {
            const deadline = Date.now() + 5000
            while (Date.now() < deadline) {
                const statusResponse = await internalHostFetch(vm.primary_host, `/vms/internal/${encodeURIComponent(vm.name)}/status`, { signal: AbortSignal.timeout(1500) })
                if (statusResponse.ok) {
                    const live = await statusResponse.json() as { status?: unknown }
                    if (typeof live.status === 'string' && live.status.trim()) {
                        status = live.status.trim().toLowerCase()
                        confirmed = status === expectedStatus
                        if (confirmed || ['error', 'failed'].includes(status)) break
                    }
                }
                await new Promise(resolve => setTimeout(resolve, 500))
            }
        } catch { /* Keep the action receipt status if the immediate host status read fails. */ }
        const shutdownResult = await run('SELECT "time"::text AS time FROM vm_shutdown WHERE name = $1 LIMIT 1', [vm.name]).catch(() => ({ rows: [] as Array<{ time?: string }> }))
        const shutdownAt = typeof shutdownResult.rows[0]?.time === 'string' ? shutdownResult.rows[0].time : undefined
        invalidateLiveVmStatus(vm.name)
        await run('UPDATE vm_details SET status = $2, volatile_last_state_power = UPPER($2), last_checked = NOW() WHERE name = $1', [vm.name, status]).catch(error => req.log.warn({ err: error, vm: vm.name }, 'Unable to refresh cached VM state after AI action.'))
        await recordSystemEvent(req, { actionType: `vm.${String(action)}`, actorId, targetType: 'vm', targetId: vm.name, context: { status, execution: 'ai_agent_tool' } })
        const message = confirmed
            ? action === 'start'
                ? shutdownAt ? `${vm.name} is running. It is scheduled to go offline at ${shutdownAt}.` : `${vm.name} is running. No automatic shutdown is currently scheduled.`
                : `${vm.name} is ${expectedStatus}.`
            : `${vm.name} ${String(action)} was requested, but the host has not confirmed that it is ${expectedStatus}. Current status: ${status}.`
        return res.send({ vm: { id: vm.name, name: vm.name, status, type: 'vm', canManage: true }, shutdownAt: shutdownAt || null, confirmed, message: payload.message ? `${message} ${String(payload.message).slice(0, 500)}` : message })
    })
}

function redactHostOutput(value: string) {
    return value
        .replace(/(Bearer\s+)[A-Za-z0-9._~+/-]+=*/gi, '$1[redacted]')
        .replace(/((?:password|token|secret|private[_ -]?key)\s*[:=]\s*)[^\s,;]+/gi, '$1[redacted]')
        .replace(/(postgres(?:ql)?:\/\/[^:\s]+:)[^@\s]+@/gi, '$1[redacted]@')
}

function isAgentToolAction(value: unknown): value is AgentToolAction {
    return value === 'list_vms' || value === 'list_hosts' || value === 'inspect_host' || value === 'run_host_task' || value === 'power_vm' || value === 'list_vm_services'
}
