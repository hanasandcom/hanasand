import test from 'node:test'
import assert from 'node:assert/strict'
import reporter, { diagnose } from './reporter.mjs'

test('502 messages identify the gateway without exposing parameters', () => {
    const issue = diagnose({ cause: new Error('HTTP 502 at https://hanasand.com/login?path=private') })
    assert.equal(issue.status, 502)
    assert.equal(issue.endpoint, 'https://hanasand.com/login')
    assert.match(issue.action, /gateway/)
})

test('contract failures never include response text', () => {
    assert.ok(!JSON.stringify(diagnose(new Error('private payload'))).includes('private'))
})

test('a passing journey is timed and reported', async () => {
    const input = [{ type: 'test:pass', data: { name: 'health', details: { duration_ms: 13.7 } } }]
    const result = JSON.parse((await reporter(input).next()).value)
    assert.equal(result.ok, true)
    assert.deepEqual(result.checks, [{ journey: 'health', ok: true, ms: 14 }])
})
