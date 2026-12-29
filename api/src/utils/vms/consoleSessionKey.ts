import { createHash } from 'node:crypto'

export function consoleSessionKey(user: string, workspace: string | null, vm: string, slot: unknown) {
    const identity = [user, workspace, vm]
    // Preserve the existing primary shell for the first tab and older clients.
    if (typeof slot === 'number' && Number.isSafeInteger(slot) && slot > 0) identity.push(String(slot))
    return createHash('sha256').update(JSON.stringify(identity)).digest('hex').slice(0, 32)
}
