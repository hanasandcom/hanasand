import type { FastifyRequest, FastifyReply } from 'fastify'
import run, { withTransaction } from '#db'
import { recordSystemEvent } from '#utils/systemEvent.ts'
import { recoveryReadOnly } from '#utils/recovery.ts'
import { reserveName } from './nginxInstances.ts'

const validName = (name: unknown): name is string =>
    typeof name === 'string' && /^[a-z0-9][a-z0-9._-]{0,62}$/i.test(name) && !reserveName.test(name)

// Return only an unambiguous canonical ID. Every operation must check its own
// permissions on this ID, never on a model-provided host, owner or workspace.
export async function resolveAgentVmName(name: string): Promise<string | null> {
    if (!validName(name)) return null
    const { rows } = await run(`
        SELECT name FROM vms WHERE (LOWER(name) = LOWER($1) OR LOWER(display_name) = LOWER($1))
        AND deleted_at IS NULL LIMIT 2
    `, [name])
    return rows.length === 1 ? rows[0].name : null
}

export async function renameAgentVm(req: FastifyRequest, res: FastifyReply, actorId: string, vmName: unknown, newName: unknown) {
    if (recoveryReadOnly()) return res.status(503).send({ error: 'Renaming is paused during recovery.' })
    if (!validName(vmName) || !validName(newName)) {
        return res.status(400).send({ error: 'Choose a valid VM and a name of 1–63 letters, digits, periods, underscores or hyphens.' })
    }
    try {
        const renamed = await withTransaction(async query => {
            const { rows } = await query(`
                SELECT name, COALESCE(display_name, name) AS previous, organization_id,
                    vm_user_can_manage(name, $2) AS manageable
                FROM vms WHERE (LOWER(name) = LOWER($1) OR LOWER(display_name) = LOWER($1))
                AND deleted_at IS NULL LIMIT 2 FOR UPDATE
            `, [vmName, actorId])
            if (rows.length !== 1 || rows[0].manageable !== true) return null
            const { name, previous, organization_id } = rows[0]
            const updated = await query(`
                UPDATE vms SET display_name = NULLIF($2, name)
                WHERE name = $1 AND deleted_at IS NULL AND vm_user_can_manage(name, $3) RETURNING name
            `, [name, newName, actorId])
            if (updated.rows.length !== 1) return null
            await recordSystemEvent(req, {
                actionType: 'vm.rename', actorId, targetType: 'vm', targetId: name, organizationId: organization_id,
                context: { previous, newName, execution: 'ai_agent_tool' },
            }, query)
            return { ok: true, previousName: previous, vm: { id: name, name: newName, type: 'vm' }, sshUser: name }
        })
        if (!renamed) return res.status(403).send({ error: 'VM management access required.' })
        return res.send(renamed)
    } catch (error) {
        if ((error as { code?: string }).code === '23505') return res.status(409).send({ error: 'VM name already in use.' })
        req.log.error({ actorId, vmName }, 'VM rename failed.')
        return res.status(500).send({ error: 'Could not rename the VM.' })
    }
}
