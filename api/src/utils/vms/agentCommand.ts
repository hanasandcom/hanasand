import type { FastifyReply, FastifyRequest } from 'fastify'
import run from '#db'
import { hasHanasandInternalPageAccess } from '#utils/auth/organizationPageAccess.ts'
import { evaluateAgentActionPolicy, redactAgentText } from '#utils/ai/actionPolicy.ts'
import { hostConsoleNames, runSshCommand, targetFor, type HostConsoleName } from '#utils/hostSshTransport.ts'
import { recoveryReadOnly } from '#utils/recovery.ts'
import { recordSystemEvent } from '#utils/systemEvent.ts'
import { vmLifecycleLock } from './lifecycleLock.ts'
import { resolveAgentVmName } from './agentRename.ts'
import { sessionCommand } from './agentShell.ts'
import { lookupExecutable, wakeForGuest } from './guestReadiness.ts'
import { machineScript } from './machineScript.ts'

function safeTranscript(text: string) {
    return redactAgentText(text.replace(/-----BEGIN [^-]*PRIVATE KEY-----[\s\S]*/g, '[redacted]'))
        .replace(/((?:password|token|secret|private[_ -]?key)\s*[:=]\s*)[^\s,;]+/gi, '$1[redacted]')
        .replace(/(postgres(?:ql)?:\/\/[^:\s]+:)[^@\s]+@/gi, '$1[redacted]@')
}

function supported(value: unknown): value is HostConsoleName {
    return typeof value === 'string' && hostConsoleNames.some(name => value === name)
}

export async function runAgentCommand(req: FastifyRequest, res: FastifyReply, actorId: string,
    body: { commandId?: unknown, poll?: unknown, sessionId?: unknown, startSession?: unknown, command?: unknown,
        host?: unknown, vmName?: unknown }) {
    const { command, host, vmName } = body
    if (recoveryReadOnly()) return res.status(503).send({ error: 'Commands paused during recovery.' })
    if ((host === undefined) === (vmName === undefined) || typeof command !== 'string' || !command.trim()
        || command.includes('\0') || Buffer.byteLength(command) > 8192) {
        return res.status(400).send({ error: 'Supply one command and exactly one host or VM.' })
    }
    if ((body.poll !== undefined && typeof body.poll !== 'boolean')
        || (body.startSession !== undefined && typeof body.startSession !== 'boolean')
        || (body.sessionId === undefined && (body.poll || body.startSession || body.commandId !== undefined))
        || (body.poll && (body.startSession || !body.commandId))) {
        return res.status(400).send({ error: 'Invalid command session.' })
    }
    const policy = await evaluateAgentActionPolicy({ action: 'generated_tool_call', content: command, prompt: command, actorId })
    if (policy.status !== 'allowed') return res.status(403).send({ error: policy.reason })

    const denied = () => res.status(403).send({ error: 'Console access required for this target.' })
    const execute = async (machine: HostConsoleName, vm?: string) => {
        const target = { actorId, targetType: vm ? 'vm' : 'host', targetId: vm || machine }
        if (!body.poll) await recordSystemEvent(req, { ...target, actionType: 'ai.command.started' })
        try {
            const result = body.sessionId === undefined
                ? JSON.parse(await runSshCommand(targetFor(machine), 'timeout -k 5 85 python3 -', machineScript(command, vm),
                    { timeoutMs: 100000, maxOutputBytes: 65536 }))
                : await sessionCommand(body.sessionId, body.startSession === true, actorId, machine, vm, command,
                    body.commandId, body.poll === true)
            if (result.pending) return res.send({ pending: true, output: safeTranscript(result.output || ''), displayCommand: safeTranscript(command) })
            if (result.closed) return res.status(409).send({ error: 'Shell unavailable or expired. Start a new debugging turn.' })
            if (result.unavailable) return res.status(409).send({ error: 'A unique running VM is required.' })
            if (!Number.isInteger(result.exitCode) || typeof result.output !== 'string') throw new Error('Invalid receipt')
            const { exitCode } = result
            const ok = exitCode === 0
            const timedOut = result.timedOut === true
            const truncated = result.truncated === true
            await recordSystemEvent(req, { ...target, actionType: 'ai.command.finished', outcome: ok ? 'success' : 'failed',
                context: { exitCode, timedOut, truncated } })
            const output = safeTranscript(result.output)
            return res.send({ ok, exitCode, output, truncated, timedOut, displayCommand: safeTranscript(command) })
        } catch {
            await recordSystemEvent(req, { ...target, actionType: 'ai.command.unverified', outcome: 'failed' })
            return res.status(502).send({ error: 'Command outcome unknown. Check the target before retrying.' })
        }
    }
    if (host !== undefined) {
        const machine = host === 'ovhcloud' ? 'ovh' : host
        if (!supported(machine) || !await hasHanasandInternalPageAccess(actorId)) return denied()
        return execute(machine)
    }
    if (typeof vmName !== 'string' || !/^[a-z0-9][a-z0-9._-]{0,62}$/i.test(vmName)) return denied()
    const name = await resolveAgentVmName(vmName)
    if (!name) return denied()
    return vmLifecycleLock(name, async () => {
        const result = await run(`
            SELECT name, primary_host, vm_user_can_manage(name, $2) AS manage FROM vms
            WHERE name = $1 AND deleted_at IS NULL AND delete_after IS NULL AND (LOWER(name) = LOWER($3) OR LOWER(display_name) = LOWER($3))
        `, [name, actorId, vmName])
        const vm = result.rows[0]
        if (result.rows.length !== 1 || !(vm.manage === true || await hasHanasandInternalPageAccess(actorId))) return denied()
        const machine = vm.primary_host === 'ovhcloud' ? 'ovh' : vm.primary_host
        if (!supported(machine)) return denied()
        if (machine === 'inspur' && !body.poll) {
            const executable = /^(?:which|command -v|type -p) ([a-z0-9][a-z0-9._+-]{0,95})$/i.exec(command.trim())?.[1]
            if (executable) {
                const report = await lookupExecutable(vm.name, executable)
                if (report) return res.send(report)
            }
            if (vm.manage === true && (body.startSession || !body.sessionId)) {
                const readiness = await wakeForGuest(vm.name, executable)
                if (typeof readiness === 'string') return res.status(409).send({ error: readiness })
                if (readiness) return res.send({ ok: true, output: JSON.stringify({
                    executable, foundInSystemPaths: readiness.found,
                }), exitCode: 0, timedOut: false, truncated: false })
                if (executable) {
                    const report = await lookupExecutable(vm.name, executable)
                    if (report) return res.send(report)
                }
            }
        }
        return execute(machine, vm.name)
    })
}
