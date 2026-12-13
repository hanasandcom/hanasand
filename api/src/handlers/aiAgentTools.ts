import type { FastifyReply, FastifyRequest } from 'fastify'
import run from '#db'
import hasInternalToken from '#utils/auth/internalToken.ts'
import { hasHanasandInternalPageAccess } from '#utils/auth/organizationPageAccess.ts'
import { recoveryReadOnly } from '#utils/recovery.ts'
import { buildAgentTarget } from '#utils/vms/buildAgentTarget.ts'
import { agentTargetSelect, type AgentTargetVmRow } from '#utils/vms/agentTargetQuery.ts'
import { withLiveVmStatuses } from '#utils/vms/status.ts'
import { hostConsoleNames, inspectHost, runSshCommand, targetFor } from '#utils/hostSshTransport.ts'

type AgentToolAction = 'list_vms' | 'list_hosts' | 'inspect_host' | 'run_host_task'
type AgentToolBody = {
    actorId?: unknown
    action?: unknown
    host?: unknown
    task?: unknown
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
        const result = await run(`
            ${agentTargetSelect}
            WHERE vm_user_has_access(v.name, $1)
            ORDER BY v.name ASC
        `, [actorId])
        const vms = await withLiveVmStatuses(result.rows as AgentTargetVmRow[])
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
                }
            }),
        })
    }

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

function redactHostOutput(value: string) {
    return value
        .replace(/(Bearer\s+)[A-Za-z0-9._~+/-]+=*/gi, '$1[redacted]')
        .replace(/((?:password|token|secret|private[_ -]?key)\s*[:=]\s*)[^\s,;]+/gi, '$1[redacted]')
        .replace(/(postgres(?:ql)?:\/\/[^:\s]+:)[^@\s]+@/gi, '$1[redacted]@')
}

function isAgentToolAction(value: unknown): value is AgentToolAction {
    return value === 'list_vms' || value === 'list_hosts' || value === 'inspect_host' || value === 'run_host_task'
}
