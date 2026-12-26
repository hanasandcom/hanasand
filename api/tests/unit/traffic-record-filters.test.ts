import { expect, mock, test } from 'bun:test'
import Fastify from 'fastify'

const query = mock(async (sql: string, params: unknown[]) => {
    expect(sql).toContain('FROM traffic_events')
    expect(params).toHaveLength(6)
    return { rows: [{ id: 3 }, { id: 2 }, { id: 1 }] }
})
mock.module('#db', () => ({ queryOnce: query, withTransaction: mock() }))
const { getLegacyTrafficRecords } = await import('../../src/handlers/traffic/legacyRecords.ts')
const server = Fastify()
server.get('/records', getLegacyTrafficRecords)

test('filtered traffic applies bound filters before paging and uses one extra match', async () => {
    const params = new URLSearchParams({ domain: 'example.test', search: 'test_%\'', method: 'GET', statusClass: '4', page: '2', limit: '2' })
    const result = await server.inject('/records?' + params)
    expect(result.json()).toEqual({ result: [{ id: 3 }, { id: 2 }], hasMore: true })
    expect(query).toHaveBeenCalledTimes(1)
    const [sql, values] = query.mock.calls[0]
    expect(values).toEqual(['example.test', 3, 2, 'test_%\'', 'GET', 400])
    expect(sql).not.toContain('test_%\'')
    expect(sql).toContain('strpos(')
    expect(sql).toContain('ORDER BY created_at DESC, id DESC')
    query.mockResolvedValueOnce({ rows: [] })
    expect((await server.inject('/records?search=absent')).json()).toEqual({ result: [], hasMore: false })
})

test('malformed filters never run a query', async () => {
    query.mockClear()
    for (const input of ['statusClass=99', 'search=x&search=y', 'method=%00', 'search=' + 'a'.repeat(513)]) {
        expect((await server.inject('/records?' + input)).statusCode).toBe(400)
    }
    expect(query).not.toHaveBeenCalled()
})
