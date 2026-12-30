import { expect, test } from 'bun:test'
import { launchBlock, reusableProbe } from '../src/app/dashboard/deployments/launchPlan'

const source = { id: 'chat', repositoryId: 'shop', deployable: true, owned: true }
const run = {
    conversationId: 'chat', repositoryId: 'shop', status: 'running' as const,
    healthcheckUrl: 'http://127.0.0.1:8080/ready',
}

test('a repeat launch reuses only the probe and requires a matching owned deployment source', () => {
    expect(reusableProbe(source, run)).toEqual({ port: 8080, path: '/ready' })
    expect(reusableProbe(source, { ...run, status: 'failed' })).toEqual({ port: 8080, path: '/ready' })
    expect(reusableProbe(source, { ...run, status: 'building' })).toBeNull()
    for (const change of [{ repositoryId: 'other' }, { id: 'other' }, { deployable: false }, { owned: false }]) {
        expect(reusableProbe({ ...source, ...change }, run)).toBeNull()
    }
})

test('probe reuse rejects nonlocal targets, ambiguous paths and query secrets', () => {
    for (const healthcheckUrl of [null, 'https://shop.test:8080/ready', 'http://127.0.0.1:65536/', 'http://127.0.0.1:0/',
        'http://127.0.0.1:8080//site', 'http://127.0.0.1:8000/a/../b', run.healthcheckUrl + '?token=private',
        run.healthcheckUrl + '#debug', run.healthcheckUrl + '%20hidden']) {
        expect(reusableProbe(source, { ...run, healthcheckUrl })).toBeNull()
    }
})

test('avoid provisioning a new VM when launch limits are exhausted or unavailable', () => {
    expect(launchBlock(null, true)).toContain('Refresh')
    expect(launchBlock(null, false)).toBe('')
    expect(launchBlock({ remaining: 0, runningRemaining: 2 }, true)).toContain('quota')
    expect(launchBlock({ remaining: 2, runningRemaining: 0 }, false)).toContain('limit')
    expect(launchBlock({ remaining: 1, runningRemaining: 1 }, true)).toBe('')
})
