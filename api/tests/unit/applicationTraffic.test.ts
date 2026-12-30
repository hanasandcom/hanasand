import { expect, test } from 'bun:test'
import { parseBatch } from '../../src/utils/applicationTraffic/model.ts'

const event = { host: 'demo.hanasand.com', at: Date.now(), backend: '10.1.2.3:8080', visitor: 'f'.repeat(40),
    status: 200, bytes: 23456, ms: 20 }

test('limits batches and removes unrelated fields', () => {
    expect(parseBatch([{ ...event, url: '/secret', ip: '192.0.2.1' }])).toEqual([event])
    expect(parseBatch([{ ...event, visitor: null }])?.[0].visitor).toBeNull()
    expect(parseBatch(Array(101).fill(event))).toBeNull()
    expect(parseBatch([])).toBeNull()
})

test('rejects stale, invalid and non-anonymous gateway records', () => {
    for (const patch of [{ at: event.at-121000 }, { at: event.at+10000 }, { host: 'app.dev/path' },
        { backend: '10.0.0.1:65536' }, { visitor: '192.0.2.1' }, { ms: 2.2 }, { bytes: -1 }, { status: 600 }]) {
        expect(parseBatch([{ ...event, ...patch }], event.at)).toBeNull()
    }
})
