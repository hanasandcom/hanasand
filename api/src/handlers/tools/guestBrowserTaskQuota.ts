import { randomUUID } from 'node:crypto'
import run from '#db'
import { withTransaction } from '#utils/db/databaseTransactions.ts'

const userTaskLimit = 50
const chatTaskLimit = 10
const leaseSeconds = 60
let schemaReady: Promise<void> | null = null

export async function reserveGuestBrowserTask(clientId: string, conversationId: string) {
    await ensureSchema()
    const leaseId = randomUUID()
    const acquired = await withTransaction(async query => {
        await query('SELECT pg_advisory_xact_lock(hashtext($1))', [`guest-browser:${clientId}`])
        const result = await query(`
            SELECT count(*)::int AS user_active,
                count(*) FILTER (WHERE conversation_id = $2)::int AS chat_active
            FROM ai_guest_browser_task_leases
            WHERE browser_client_id = $1 AND expires_at > NOW()
        `, [clientId, conversationId])
        const userActive = Number(result.rows[0]?.user_active || 0)
        const chatActive = Number(result.rows[0]?.chat_active || 0)
        if (userActive >= userTaskLimit || chatActive >= chatTaskLimit) return false
        await query(`
            INSERT INTO ai_guest_browser_task_leases (
                lease_id, browser_client_id, conversation_id, expires_at
            ) VALUES ($1::uuid, $2, $3, NOW() + ($4 * INTERVAL '1 second'))
        `, [leaseId, clientId, conversationId, leaseSeconds])
        return true
    })
    if (!acquired) {
        return { acquired: false as const, message: 'Browser limit reached: up to 10 tabs per chat and 50 tabs per user.' }
    }
    return { acquired: true as const, release: () => releaseGuestBrowserTask(leaseId) }
}

async function releaseGuestBrowserTask(leaseId: string) {
    try {
        await run('DELETE FROM ai_guest_browser_task_leases WHERE lease_id = $1::uuid', [leaseId])
    } catch {
        // Expiring the lease still releases capacity if the completion write fails.
    }
}

async function ensureSchema() {
    if (!schemaReady) {
        schemaReady = run(`
            CREATE TABLE IF NOT EXISTS ai_guest_browser_task_leases (
                lease_id UUID PRIMARY KEY,
                browser_client_id TEXT NOT NULL,
                conversation_id TEXT NOT NULL,
                expires_at TIMESTAMPTZ NOT NULL
            )
        `).then(async () => {
            await run(`CREATE INDEX IF NOT EXISTS idx_ai_guest_browser_leases_client_expiry
                ON ai_guest_browser_task_leases(browser_client_id, expires_at)`)
        }).then(() => undefined).catch(error => {
            schemaReady = null
            throw error
        })
    }
    await schemaReady
}

export function isGuestBrowserIdentifier(value: unknown): value is string {
    return typeof value === 'string'
        && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}
