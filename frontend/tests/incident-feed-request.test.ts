import assert from 'node:assert/strict'
import { test } from 'bun:test'
import { requestIncidents } from '../src/app/requestIncidents'

test('forwards incident feed parameters and maps responses and errors', async () => {
    const params = new URLSearchParams({ limit: '50', offset: '10', q: 'Acme' })
    let requestedUrl = ''
    let requestCache = ''
    const feed = await requestIncidents(params, async (input, init) => {
        requestedUrl = String(input)
        requestCache = init?.cache || ''
        return new Response(JSON.stringify({ status: 'checking', items: [{ id: '1', actor: 'Actor', company: 'Acme' }] }), { status: 202 })
    })

    assert.equal(requestedUrl, '/api/public/incidents?limit=50&offset=10&q=Acme')
    assert.equal(requestCache, 'default')
    assert.equal(feed.status, 'checking')
    assert.equal(feed.items[0]?.company, 'Acme')

    await assert.rejects(
        requestIncidents(new URLSearchParams(), async () => new Response('{}', { status: 503 })),
        { message: 'activity-status:503' },
    )
})
