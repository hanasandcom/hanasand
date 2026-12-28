import { hostCapacity } from '#utils/hostCapacity.ts'
import { vmCatalog } from '#utils/vms/catalog.ts'
import { runAgentProject } from '#utils/vms/agentProject.ts'
import { runAgentCommand } from '#utils/vms/agentCommand.ts'
import { renameAgentVm, resolveAgentVmName } from '#utils/vms/agentRename.ts'
import { workloadScript } from '#utils/vms/agentWorkload.ts'
import { executeHostPower } from './hostDetails.ts'
import type { FastifyReply, FastifyRequest } from 'fastify'
import run from '#db'
import hasInternalToken from '#utils/auth/internalToken.ts'
import { hasHanasandInternalPageAccess } from '#utils/auth/organizationPageAccess.ts'
import { recoveryReadOnly } from '#utils/recovery.ts'
import { buildAgentTarget } from '#utils/vms/buildAgentTarget.ts'
import { agentTargetSelect, type AgentTargetVmRow } from '#utils/vms/agentTargetQuery.ts'
import { withLiveVmStatuses } from '#utils/vms/status.ts'
import { hostConsoleNames, hostLabels, inspectHost, runSshCommand, targetFor } from '#utils/hostSshTransport.ts'
import { hasVmAccess } from '#utils/vms/access.ts'
import { confirmedPowerState } from '#utils/vms/powerReceipt.ts'
import { vmLifecycleLock } from '#utils/vms/lifecycleLock.ts'
import { internalHostFetch } from '#utils/vms/hostTransport.ts'
import { inspectAgentVmRuntime, readShutdownQueue } from '#utils/vms/agentRuntime.ts'
import { invalidateLiveVmStatus } from '#utils/vms/status.ts'
import { recordSystemEvent } from '#utils/systemEvent.ts'
import { MailAccessDenied } from '#utils/mail/shared.ts'
import { getMailAccess } from '#utils/mail/accounts.ts'
import { getMailboxList, getMessageWithSession, searchMessagePageWithSession } from '#utils/mail/jmap.ts'

type AgentToolAction =
    | 'project_target' | 'project_test' | 'project_deploy'
    | 'run_command' | 'rename_vm'
    | 'run_workload' | 'preview_nginx'
    | 'list_vms' | 'list_hosts' | 'inspect_host' | 'run_host_task'
    | 'power_vm' | 'list_vm_services' | 'power_host'
    | 'search_mail' | 'read_mail' | 'tool_catalog'
type AgentToolBody = {
    commandId?: unknown
    poll?: unknown
    sessionId?: unknown
    startSession?: unknown
    newName?: unknown
    command?: unknown
    inventoryOnly?: boolean
    catalog?: boolean
    actorId?: unknown
    action?: unknown
    host?: unknown
    hostAction?: unknown
    task?: unknown
    vmName?: unknown
    vmAction?: unknown
    catalogOperation?: unknown
    catalogScope?: unknown
    organizationId?: unknown
    toolName?: unknown
    toolDefinition?: unknown
    mailboxUser?: unknown
    mailboxId?: unknown
    messageId?: unknown
    query?: unknown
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

    if (action === 'project_target' || action === 'project_test' || action === 'project_deploy') {
        return runAgentProject(req, res, actorId, body)
    }
    if (action === 'run_command') return runAgentCommand(req, res, actorId, body)
    if (action === 'rename_vm') {
        if (recoveryReadOnly()) return res.status(503).send({ error: 'Renames paused during recovery.' })
        if (body.host !== undefined || body.command !== undefined) return res.status(400).send({ error: 'Choose one VM.' })
        return renameAgentVm(req, res, actorId, body.vmName, body.newName)
    }
    if (action === 'tool_catalog') return handleToolCatalog(req, res, actorId, body)
    if (action === 'search_mail' || action === 'read_mail') {
        try {
            return await runAgentMailAction(req, res, actorId, body)
        } catch (error) {
            if (error instanceof MailAccessDenied) return res.status(403).send({ error: 'This mailbox is not available to your account.' })
            throw error
        }
    }

    if (action === 'list_vms') {
        if (body.catalog === true) return res.send({ vms: await vmCatalog(actorId) })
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
                    os: vm.os,
                    imageDescription: target.imageDescription,
                    ipv4: target.network.ipv4,
                    cpu: target.resources.cpu,
                    memory: target.resources.memory,
                    canManage: manageableNames.has(vm.name.toLowerCase()),
                }
            }),
        })
    }

    if (action === 'list_vm_services') {
        const rawName = typeof body.vmName === 'string' ? body.vmName : ''
        const name = await resolveAgentVmName(rawName)
        if (!name || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,62}$/.test(name)) return res.status(400).send({ error: 'Choose a valid VM.' })
        const access = await run(`
            SELECT name, primary_host, vm_user_can_manage(name, $2) AS manage
            FROM vms WHERE LOWER(name) = LOWER($1) AND vm_user_has_access(name, $2) AND deleted_at IS NULL LIMIT 1
        `, [name, actorId])
        const vm = access.rows[0] as { name: string; primary_host: string; manage: boolean } | undefined
        if (!vm) return res.status(404).send({ error: 'VM not found or not available to this account.' })
        return res.send({ vmName: vm.name, ...await inspectAgentVmRuntime(vm, vm.manage === true) })
    }

    if (action === 'run_workload' || action === 'preview_nginx') {
        if (recoveryReadOnly()) return res.status(503).send({ error: 'Workloads paused during recovery.' })
        const preview = action === 'preview_nginx'
        const command = preview ? 'nginx' : body.command
        if (typeof command !== 'string' || !command.trim() || Buffer.byteLength(command) > 8192 || command.includes('\0')) {
            return res.status(400).send({ error: 'Invalid workload command.' })
        }
        async function execute(host: string, vm?: string) {
            if (host !== 'inspur' && host !== 'ovh') return res.status(400).send({ error: 'Unsupported host.' })
            try {
                const script = workloadScript(vm, command as string, preview)
                await recordSystemEvent(req, { actionType: 'ai.workload', actorId, targetType: vm ? 'vm' : 'host',
                    targetId: vm || host, context: { preview } })
                const output = await runSshCommand(targetFor(host), 'timeout 150 python3 -', script,
                    { timeoutMs: 155000, maxOutputBytes: 65536 })
                const receipt = JSON.parse(output)
                if (preview) {
                    if (!vm || receipt.ok !== true || !Number.isInteger(receipt.port)
                        || receipt.port < 1 || receipt.port > 65535) throw new Error()
                    return res.send({ ok: true, expiresInSeconds: 900,
                        url: 'https://' + receipt.port + '-' + vm.toLowerCase() + '.hanasand.com' })
                }
                return res.send({ ok: receipt.ok === true, exitCode: receipt.exitCode,
                    output: String(receipt.output).slice(0, 8192), truncated: receipt.truncated === true })
            } catch {
                return res.status(502).send({
                    error: 'Could not verify workload. Check Docker availability and target status before retrying.',
                })
            }
        }
        if (body.host !== undefined) {
            if (preview || body.vmName !== undefined || typeof body.host !== 'string') {
                return res.status(400).send({ error: 'Choose one target.' })
            }
            if (!await hasHanasandInternalPageAccess(actorId)) return res.status(403).send({ error: 'Host access required.' })
            return execute(body.host)
        }
        const name = typeof body.vmName === 'string' ? await resolveAgentVmName(body.vmName) : null
        if (typeof name !== 'string' || !/^[a-z0-9][a-z0-9-]{0,62}$/i.test(name)) return res.status(400).send({ error: 'Invalid VM name.' })
        return vmLifecycleLock(name, async () => {
            const result = await run('SELECT name, primary_host FROM vms WHERE LOWER(name) = LOWER($1) AND deleted_at IS NULL', [name])
            const vm = result.rows[0]
            if (result.rows.length !== 1 || !await hasVmAccess(vm.name, actorId, true)) {
                return res.status(403).send({ error: 'VM management access required.' })
            }
            return execute(vm.primary_host === 'ovhcloud' ? 'ovh' : vm.primary_host, vm.name)
        })
    }
    if (action === 'power_vm') return runAgentVmPowerAction(req, res, actorId, body)

    if (!await hasHanasandInternalPageAccess(actorId)) {
        return res.status(403).send({ error: 'Hanasand Content access or higher required.' })
    }

    if (action === 'list_hosts') {
        if (body.inventoryOnly === true) {
            return res.send({ hosts: hostConsoleNames.map(id => ({ id, name: hostLabels[id] })) })
        }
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
        const target = host as typeof hostConsoleNames[number]
        const [{ id, name, status, hostname, operatingSystem }, capacity] = await Promise.all([
            inspectHost(target), hostCapacity(target).catch(() => null),
        ])
        return res.send({ host: { id, name, status, hostname, operatingSystem, capacity } })
    }
    if (action === 'power_host') {
        if (body.hostAction !== 'poweroff' && body.hostAction !== 'reboot') return res.status(400).send({ error: 'Choose power off or reboot.' })
        return executeHostPower(req, res, actorId, host as typeof hostConsoleNames[number], body.hostAction)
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

async function runAgentMailAction(_req: FastifyRequest, res: FastifyReply, actorId: string, body: AgentToolBody) {
    res.header('Cache-Control', 'private, no-store')
    const requestedMailbox = typeof body.mailboxUser === 'string' ? body.mailboxUser.trim() : ''
    if (requestedMailbox.length > 200) return res.status(400).send({ error: 'Choose a valid mailbox.' })

    if (body.action === 'search_mail') {
        const query = typeof body.query === 'string' ? body.query.trim() : ''
        if (!query || query.length > 200) return res.status(400).send({ error: 'Enter a mail search of 1 to 200 characters.' })
        const access = await getMailAccess(actorId, requestedMailbox || actorId)
        const mailboxData = await getMailboxList(access.username, access.password)
        const results: Array<Record<string, unknown>> = []
        let searchTruncated = mailboxData.mailboxes.length > 16
        for (const mailbox of mailboxData.mailboxes.slice(0, 16)) {
            const page = await searchMessagePageWithSession(
                access.username,
                access.password,
                mailboxData.session,
                mailboxData.accountId,
                mailbox.id,
                query,
                undefined,
                8
            )
            for (const message of page.messages) {
                results.push({
                    id: message.id,
                    subject: cleanMailField(message.subject, 300),
                    from: message.from
                        .map(address => ({
                            name: cleanMailField(address.name || '', 150),
                            email: cleanMailField(address.email, 254),
                        }))
                        .slice(0, 5),
                    receivedAt: cleanMailField(message.receivedAt, 80),
                    preview: cleanMailField(message.preview, 500),
                    hasAttachment: message.hasAttachment,
                    mailboxUser: access.targetUser,
                    mailboxId: mailbox.id,
                    mailboxName: mailbox.name,
                })
            }
        }
        const uniqueResults = [...new Map(results.map(result => [`${result.mailboxUser}:${result.id}`, result])).values()]
        uniqueResults.sort((left, right) => String(right.receivedAt || '').localeCompare(String(left.receivedAt || '')))
        if (uniqueResults.length > 20) searchTruncated = true
        return res.send({
            query,
            results: uniqueResults.slice(0, 20),
            searchedAccounts: 1,
            searchTruncated,
        })
    }

    const messageId = typeof body.messageId === 'string' ? body.messageId.trim() : ''
    const mailboxId = typeof body.mailboxId === 'string' ? body.mailboxId.trim() : ''
    if (!messageId || messageId.length > 200 || !mailboxId || mailboxId.length > 200) {
        return res.status(400).send({ error: 'Choose a message from the search results.' })
    }
    const access = await getMailAccess(actorId, requestedMailbox || undefined)
    const mailboxData = await getMailboxList(access.username, access.password)
    const mailbox = mailboxData.mailboxes.find(item => item.id === mailboxId)
    if (!mailbox) return res.status(404).send({ error: 'The selected message is no longer available in that mailbox.' })
    const message = await getMessageWithSession(access.username, access.password, mailboxData.session, mailboxData.accountId, messageId)
    if (!message || !message.mailboxIds.includes(mailboxId)) {
        return res.status(404).send({ error: 'The selected message is no longer available in that mailbox.' })
    }
    return res.send({
        message: {
            id: message.id,
            subject: cleanMailField(message.subject, 300),
            from: message.from.slice(0, 5).map(address => ({
                name: cleanMailField(address.name || '', 150),
                email: cleanMailField(address.email, 254),
            })),
            to: message.to.slice(0, 10).map(address => ({
                name: cleanMailField(address.name || '', 150),
                email: cleanMailField(address.email, 254),
            })),
            receivedAt: cleanMailField(message.receivedAt, 80),
            text: cleanMailField(message.textBody, 20_000, true),
            attachments: message.attachments.map(item => ({
                blobId: cleanMailField(item.blobId, 512),
                name: cleanMailField(item.name, 255),
                type: cleanMailField(item.type, 120),
                size: Math.max(0, Math.trunc(item.size || 0)),
            })).slice(0, 30),
            mailboxUser: access.targetUser,
            mailboxId,
        },
    })
}

function cleanMailField(value: string, maxLength: number, keepNewlines = false) {
    return value.replace(/\p{Cc}/gu, char => keepNewlines && /[\t\r\n]/.test(char) ? char : ' ')
        .replace(/\r\n?/g, '\n').trim().slice(0, maxLength)
}

async function runAgentVmPowerAction(req: FastifyRequest, res: FastifyReply, actorId: string, body: AgentToolBody) {
    const rawName = typeof body.vmName === 'string' ? body.vmName : ''
    const name = await resolveAgentVmName(rawName)
    const action = body.vmAction
    if (!name || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,62}$/.test(name) || !['start', 'stop', 'restart'].includes(String(action))) {
        return res.status(400).send({ error: 'Choose a valid VM and start, stop, or restart action.' })
    }
    return vmLifecycleLock(name, async () => {
        const result = await run('SELECT name, primary_host, deleted_at FROM vms WHERE LOWER(name) = LOWER($1) LIMIT 1', [name])
        const vm = result.rows[0] as { name: string; primary_host: string; deleted_at: string | null } | undefined
        if (!vm) return res.status(404).send({ error: `Virtual machine ${name} was not found.` })
        if (!await hasVmAccess(vm.name, actorId, true)) return res.status(403).send({ error: 'You do not have access to manage this virtual machine.' })
        if (vm.deleted_at) return res.status(409).send({ error: 'This VM is scheduled for deletion. Restore it before starting.' })
        const response = await internalHostFetch(vm.primary_host, `/vms/internal/${encodeURIComponent(vm.name)}/${action}`, { method: 'POST', headers: { 'User-Agent': 'hanasand_internal' } })
        const text = await response.text()
        let payload: Record<string, unknown>
        try { payload = text ? JSON.parse(text) as Record<string, unknown> : {} } catch { return res.status(502).send({ error: text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() || `Unable to ${String(action)} ${vm.name}.` }) }
        if (!response.ok) return res.status(response.status).send({ error: payload.error || `Unable to ${String(action)} ${vm.name}.` })
        const expectedStatus = action === 'stop' ? 'stopped' : 'running'
        let status = confirmedPowerState(payload, vm.name, expectedStatus) || 'transitioning'
        let confirmed = status === expectedStatus
        try {
            const deadline = Date.now() + 5000
            while (!confirmed && Date.now() < deadline) {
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
        invalidateLiveVmStatus(vm.name)
        await run('UPDATE vm_details SET status = $2, volatile_last_state_power = UPPER($2), last_checked = NOW() WHERE name = $1', [vm.name, status]).catch(error => req.log.warn({ err: error, vm: vm.name }, 'Unable to refresh cached VM state after AI action.'))
        await recordSystemEvent(req, { actionType: `vm.${String(action)}`, actorId, targetType: 'vm', targetId: vm.name, context: { status, execution: 'ai_agent_tool' } })
        const runtime = confirmed && status === 'running' ? await inspectAgentVmRuntime(vm, true) : await readShutdownQueue(vm.name)
        const message = confirmed
            ? `${vm.name} is ${expectedStatus}.`
            : `${vm.name} ${String(action)} was requested, but the host has not confirmed that it is ${expectedStatus}. Current status: ${status}.`
        return res.send({ vm: { id: vm.name, name: vm.name, status, type: 'vm', canManage: true }, ...runtime, confirmed, message })
    })
}

function redactHostOutput(value: string) {
    return value
        .replace(/(Bearer\s+)[A-Za-z0-9._~+/-]+=*/gi, '$1[redacted]')
        .replace(/((?:password|token|secret|private[_ -]?key)\s*[:=]\s*)[^\s,;]+/gi, '$1[redacted]')
        .replace(/(postgres(?:ql)?:\/\/[^:\s]+:)[^@\s]+@/gi, '$1[redacted]@')
}

function isAgentToolAction(value: unknown): value is AgentToolAction {
    return value === 'list_vms' || value === 'list_hosts' || value === 'inspect_host'
        || value === 'project_target' || value === 'project_test' || value === 'project_deploy'
        || value === 'run_command' || value === 'rename_vm'
        || value === 'run_workload' || value === 'preview_nginx'
        || value === 'run_host_task' || value === 'power_vm' || value === 'list_vm_services'
        || value === 'power_host'
        || value === 'search_mail' || value === 'read_mail' || value === 'tool_catalog'
}

type StoredToolDefinition = {
    name: string
    description: string
    parameters: Record<string, { type: 'string' | 'number' | 'boolean'; description: string; required?: boolean }>
    steps: Array<{ tool: string; arguments: Record<string, unknown> }>
}

const catalogSafeTools = new Set([
    'search_web', 'list_files', 'grep_repo', 'read_file', 'edit_file', 'batch_edit_files', 'write_file',
    'run_command', 'scaffold_nextjs_app', 'scaffold_nextjs_docker_app', 'scaffold_fastify_postgres_app',
    'scaffold_fastify_worker_redis_app', 'generate_nextjs_marketing_site', 'start_process',
    'inspect_process', 'stop_process', 'compose_up', 'compose_logs', 'compose_down', 'wait_for_http',
    'http_request', 'browser_task', 'hanasand_host_tool', 'hanasand_chat_history_tool',
])
const catalogReservedNames = new Set([
    'list_tool_catalogs', 'create_tool', 'update_tool', 'delete_tool', 'run_custom_tool', ...catalogSafeTools,
])
let toolCatalogSchemaPromise: Promise<void> | null = null

async function ensureToolCatalogSchema() {
    toolCatalogSchemaPromise ||= run(`
        CREATE TABLE IF NOT EXISTS ai_agent_tool_catalog_entries (
            id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
            catalog_scope TEXT NOT NULL CHECK (catalog_scope IN ('common', 'organization', 'user')),
            scope_id TEXT NOT NULL DEFAULT '',
            name TEXT NOT NULL,
            definition JSONB NOT NULL,
            created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            updated_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            CHECK ((catalog_scope = 'common' AND scope_id = '') OR (catalog_scope <> 'common' AND scope_id <> ''))
        );
        CREATE UNIQUE INDEX IF NOT EXISTS ai_agent_tool_catalog_unique_name
            ON ai_agent_tool_catalog_entries (catalog_scope, scope_id, lower(name));
        CREATE INDEX IF NOT EXISTS ai_agent_tool_catalog_scope_updated
            ON ai_agent_tool_catalog_entries (catalog_scope, scope_id, updated_at DESC);
    `).then(() => undefined).catch(error => {
        toolCatalogSchemaPromise = null
        throw error
    })
    await toolCatalogSchemaPromise
}

function validToolDefinition(value: unknown): value is StoredToolDefinition {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false
    const definition = value as Partial<StoredToolDefinition>
    if (typeof definition.name !== 'string' || !/^[a-z][a-z0-9_]{1,47}$/.test(definition.name) || catalogReservedNames.has(definition.name)) return false
    if (typeof definition.description !== 'string' || !definition.description.trim() || definition.description.length > 500) return false
    if (!definition.parameters || typeof definition.parameters !== 'object' || Array.isArray(definition.parameters)) return false
    if (Object.keys(definition.parameters).length > 20 || !Object.entries(definition.parameters).every(([key, parameter]) => (
        /^[a-z][a-zA-Z0-9_]{0,47}$/.test(key) && Boolean(parameter && typeof parameter === 'object'
            && ['string', 'number', 'boolean'].includes(parameter.type)
            && typeof parameter.description === 'string'
            && (parameter.required === undefined || typeof parameter.required === 'boolean'))
    ))) return false
    if (!Array.isArray(definition.steps) || definition.steps.length < 1 || definition.steps.length > 12) return false
    if (!definition.steps.every(step => Boolean(step && typeof step === 'object' && catalogSafeTools.has(step.tool)
        && step.tool !== 'create_tool' && step.tool !== 'update_tool' && step.tool !== 'delete_tool'
        && step.tool !== 'run_custom_tool' && step.tool !== 'tool_catalog'
        && step.arguments && typeof step.arguments === 'object' && !Array.isArray(step.arguments)))) return false
    return Buffer.byteLength(JSON.stringify(definition), 'utf8') <= 48_000
}

async function handleToolCatalog(req: FastifyRequest, res: FastifyReply, actorId: string, body: AgentToolBody) {
    res.header('Cache-Control', 'private, no-store')
    const operation = typeof body.catalogOperation === 'string' ? body.catalogOperation : ''
    const scope = body.catalogScope
    if (!['list', 'get', 'create', 'update', 'delete'].includes(operation)) return res.status(400).send({ error: 'Choose a supported tool catalog operation.' })
    await ensureToolCatalogSchema()

    const memberships = await run(`
        SELECT organization.id, organization.name, membership.role
          FROM organization_members membership
          JOIN organizations organization ON organization.id = membership.organization_id AND organization.status = 'active'
         WHERE membership.user_id = $1 AND membership.status = 'active'
         ORDER BY lower(organization.name), organization.id
    `, [actorId])
    const organizations = memberships.rows as Array<{ id: string; name: string; role: string }>
    const canEditOrganization = (organizationId: string) => organizations.some(row =>
        row.id === organizationId && ['owner', 'admin', 'content'].includes(row.role))
    const canReadOrganization = (organizationId: string) => organizations.some(row => row.id === organizationId)
    const canEditCommon = await hasHanasandInternalPageAccess(actorId)

    if (operation === 'list') {
        const common = await run(`SELECT name, definition, updated_at FROM ai_agent_tool_catalog_entries
                WHERE catalog_scope = 'common' ORDER BY lower(name) LIMIT 100`)
        const personal = await run(`SELECT name, definition, updated_at FROM ai_agent_tool_catalog_entries
                WHERE catalog_scope = 'user' AND scope_id = $1 ORDER BY lower(name) LIMIT 100`, [actorId])
        const organizationIds = organizations.map(row => row.id)
        const organizationTools = organizationIds.length
            ? await run(`SELECT scope_id AS organization_id, name, definition, updated_at FROM ai_agent_tool_catalog_entries
                WHERE catalog_scope = 'organization' AND scope_id = ANY($1::text[]) ORDER BY lower(name)`, [organizationIds])
            : { rows: [] as Array<Record<string, unknown>> }
        return res.send({ catalogs: {
            common: common.rows,
            user: personal.rows,
            organizations: organizations.map(organization => ({
                id: organization.id,
                name: organization.name,
                role: organization.role,
                canEdit: canEditOrganization(organization.id),
                tools: organizationTools.rows.filter((row: { organization_id?: string }) => row.organization_id === organization.id),
            })),
            permissions: { canEditCommon },
        } })
    }

    const toolName = typeof body.toolName === 'string' ? body.toolName.trim() : ''
    if (!/^[a-z][a-z0-9_]{1,47}$/.test(toolName)) return res.status(400).send({ error: 'Choose a valid tool name.' })
    if (scope !== 'common' && scope !== 'organization' && scope !== 'user') return res.status(400).send({ error: 'Choose common, organization, or user scope.' })
    const organizationId = typeof body.organizationId === 'string' ? body.organizationId.trim() : ''
    let scopeId = ''
    if (scope === 'user') scopeId = actorId
    if (scope === 'organization') {
        if (!organizationId || !canReadOrganization(organizationId)) return res.status(403).send({ error: 'This organization tool catalog is unavailable to your account.' })
        if (operation !== 'get' && operation !== 'list' && !canEditOrganization(organizationId))
            return res.status(403).send({ error: 'Organization Content access required.' })
        scopeId = organizationId
    }
    if (scope === 'common' && operation !== 'get' && operation !== 'list' && !canEditCommon) {
        return res.status(403).send({ error: 'Common tools require Hanasand Content access. Try your own catalog.' })
    }

    if (operation === 'get') {
        const result = await run('SELECT name, definition, updated_at FROM ai_agent_tool_catalog_entries WHERE catalog_scope = $1 AND scope_id = $2 AND lower(name) = lower($3) LIMIT 1', [scope, scopeId, toolName])
        const row = result.rows[0]
        if (!row) return res.status(404).send({ error: 'Custom tool not found in this catalog.' })
        return res.send({ tool: row })
    }
    if (operation === 'delete') {
        const result = await run('DELETE FROM ai_agent_tool_catalog_entries WHERE catalog_scope = $1 AND scope_id = $2 AND lower(name) = lower($3) RETURNING name', [scope, scopeId, toolName])
        if (!result.rows.length) return res.status(404).send({ error: 'Custom tool not found in this catalog.' })
        return res.send({ ok: true, scope, organizationId: scope === 'organization' ? scopeId : null, name: toolName })
    }

    if (!validToolDefinition(body.toolDefinition) || body.toolDefinition.name !== toolName) {
        return res.status(400).send({ error: 'The tool definition is invalid or its name does not match.' })
    }
    const scopeCount = await run('SELECT count(*)::integer AS count FROM ai_agent_tool_catalog_entries WHERE catalog_scope = $1 AND scope_id = $2', [scope, scopeId])
    const existingName = await run('SELECT 1 FROM ai_agent_tool_catalog_entries WHERE catalog_scope = $1 AND scope_id = $2 AND lower(name) = lower($3) LIMIT 1', [scope, scopeId, toolName])
    if (Number(scopeCount.rows[0]?.count || 0) >= 100 && !existingName.rows.length) return res.status(409).send({ error: 'This tool catalog is full (100 tools). Remove an unused tool first.' })
    const result = await run(`
        INSERT INTO ai_agent_tool_catalog_entries (catalog_scope, scope_id, name, definition, created_by, updated_by)
        VALUES ($1, $2, $3, $4::jsonb, $5, $5)
        ON CONFLICT (catalog_scope, scope_id, (lower(name)))
        DO UPDATE SET definition = EXCLUDED.definition, updated_by = EXCLUDED.updated_by, updated_at = NOW()
        RETURNING name, definition, updated_at
    `, [scope, scopeId, toolName, JSON.stringify(body.toolDefinition), actorId])
    return res.send({ ok: true, scope, organizationId: scope === 'organization' ? scopeId : null, tool: result.rows[0] })
}
