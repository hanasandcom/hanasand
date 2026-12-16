import { expect, mock, test } from 'bun:test'

type Lease = { clientId: string, chatId: string }
const leases = new Map<string, Lease>()

mock.module('#db', () => ({
    default: async (sql: string, params: unknown[] = []) => {
        if (sql.includes('DELETE FROM ai_guest_browser_task_leases')) leases.delete(String(params[0]))
        return { rows: [] }
    },
}))

mock.module('#utils/db/databaseTransactions.ts', () => ({
    withTransaction: async (work: (query: (sql: string, params?: unknown[]) => Promise<unknown>) => Promise<unknown>) => work(
        async (sql, params = []) => {
            if (sql.includes('SELECT count(*)')) {
                const userLeases = [...leases.values()].filter(lease => lease.clientId === params[0])
                return { rows: [{
                    user_active: userLeases.length,
                    chat_active: userLeases.filter(lease => lease.chatId === params[1]).length,
                }] }
            }
            if (sql.includes('INSERT INTO ai_guest_browser_task_leases')) {
                leases.set(String(params[0]), { clientId: String(params[1]), chatId: String(params[2]) })
            }
            return { rows: [] }
        }
    ),
}))

const { reserveGuestBrowserTask } = await import('../../src/handlers/tools/guestBrowserTaskQuota.ts')

test('guest browser quota allows ten per chat and fifty per browser identity', async () => {
    const clientId = '00000000-0000-4000-8000-000000000001'
    const chats = Array.from({ length: 5 }, (_, index) => `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`)
    const reservations = []
    for (const chatId of chats) {
        for (let index = 0; index < 10; index += 1) {
            reservations.push(await reserveGuestBrowserTask(clientId, chatId))
        }
    }

    expect(reservations.every(reservation => reservation.acquired)).toBe(true)
    expect((await reserveGuestBrowserTask(clientId, chats[0])).acquired).toBe(false)
    expect((await reserveGuestBrowserTask(clientId, '00000000-0000-4000-8000-000000000099')).acquired).toBe(false)

    if (reservations[0]?.acquired) await reservations[0].release()
    expect((await reserveGuestBrowserTask(clientId, chats[0])).acquired).toBe(true)
})
