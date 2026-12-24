import { createHash } from 'node:crypto'
import type { FastifyReply, FastifyRequest } from 'fastify'
import run from '#db'
import { runSshCommand, targetFor } from '#utils/hostSshTransport.ts'
import { recoveryReadOnly } from '#utils/recovery.ts'
import { recordSystemEvent } from '#utils/systemEvent.ts'
import { redactAgentText } from '#utils/ai/actionPolicyRedaction.ts'
import { vmLifecycleLock } from './lifecycleLock.ts'
import { resolveAgentVmName } from './agentRename.ts'
import { projectScript, projectDockerfile, projectCompose } from './projectRunner.ts'

type Input = {
    action?: unknown
    vmName?: unknown
    repo?: unknown
    files?: unknown
    command?: unknown
    revision?: unknown
    digest?: unknown
    port?: unknown
}
const hash = (text: string) => createHash('sha256').update(text).digest('hex')

export async function runAgentProject(req: FastifyRequest, res: FastifyReply, actorId: string, body: Input) {
    if (recoveryReadOnly()) return res.status(503).send({ error: 'Projects paused during recovery.' })
    const denied = () => res.status(403).send({ error: 'VM management access required.' })
    const vmName = body.vmName
    if (typeof vmName !== 'string') return denied()
    const name = await resolveAgentVmName(vmName)
    if (!name) return denied()
    return vmLifecycleLock(name, async () => {
        const { rows } = await run(`
            SELECT primary_host FROM vms WHERE name = $1 AND deleted_at IS NULL AND vm_user_can_manage(name,$2)
            AND (LOWER(name) = LOWER($3) OR LOWER(display_name) = LOWER($3))
        `, [name, actorId, vmName])
        if (rows.length !== 1) return denied()
        const host = rows[0].primary_host === 'ovhcloud' ? 'ovh' : rows[0].primary_host
        if (host !== 'inspur' && host !== 'ovh') return denied()
        if (body.action === 'project_target') {
            return res.send({ ok: true, vmName: name, dockerfile: projectDockerfile, compose: projectCompose })
        }
        const { files, repo, port, command = '' } = body
        const deploy = body.action === 'project_deploy'
        if (typeof repo !== 'string' || !/^[\w-]+\/[\w-][\w.-]{0,99}$/.test(repo)
            || typeof port !== 'number' || !Number.isInteger(port) || port < 1024 || port > 65535
            || !Array.isArray(files) || !files.length || files.length > 256
            || files.some(file => typeof file?.path !== 'string' || typeof file.content !== 'string')
            || typeof command !== 'string' || Buffer.byteLength(command) > 8192 || command.includes('\0')) {
            return res.status(400).send({ error: 'Invalid project input.' })
        }
        const identity = hash(JSON.stringify([actorId, name, repo.toLowerCase()])).slice(0, 16)
        const digest = hash(JSON.stringify({ files, command }))
        const key = 'ha-' + identity + ':' + digest
        if (deploy && (digest !== body.digest || typeof body.revision !== 'string' || !/^[a-f0-9]{40}$/.test(body.revision))) {
            return res.status(409).send({ error: 'Test the exact release before deployment.' })
        }
        let script: string
        try { script = projectScript(name, files, command, key, deploy, port) }
        catch { return res.status(400).send({ error: 'Invalid project files or test command.' }) }
        const audit = { actorId, targetType: 'vm', targetId: name, context: { digest, revision: body.revision, port } }
        await recordSystemEvent(req, { ...audit, actionType: deploy ? 'ai.project.deploy' : 'ai.project.test' })
        try {
            const raw = await runSshCommand(targetFor(host), 'timeout -k 5 480 python3 -', script,
                { timeoutMs: 495000, maxOutputBytes: 128000 })
            const result = JSON.parse(raw)
            const ok = result.ok === true && result.exitCode === 0
            return res.send({ ok, digest, exitCode: result.exitCode, timedOut: result.timedOut === true,
                truncated: result.truncated === true, output: redactAgentText(String(result.output || '')).slice(-8192) })
        } catch {
            return res.status(502).send({ error: 'Could not verify the project operation. Check VM and Docker status.' })
        }
    })
}
