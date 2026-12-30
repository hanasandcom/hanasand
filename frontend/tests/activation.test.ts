import { expect, test } from 'bun:test'
import { activationSteps } from '../src/app/dashboard/activation/steps'
import { cohort, exportCohorts, percentage } from '../src/app/dashboard/management/organizations/adoption'
import { appPagePath } from '../src/utils/routes/appRoutes'
import protectedPath from '../src/utils/proxy/pathIsAllowedWhileUnauthorized'

test('workspace setup and integrations are protected, public guides remain accessible', () => {
    for (const route of ['/activation', '/integrations', '/notifications']) expect(protectedPath(appPagePath(route))).toBe(false)
    expect(protectedPath(appPagePath('/getting-started'))).toBe(true)
})

test('missing access is distinct from an empty list and another organization is never counted', () => {
    expect(activationSteps('a', { organizationId: 'b', activeMemberCount: 3 }).every(row => row.done === undefined)).toBe(true)
    const empty = activationSteps('a', { organizationId: 'a', activeMemberCount: 1 }, [])
    expect(empty.map(r => r.done)).toEqual([undefined, undefined, false, false, false])
    expect(activationSteps('a', undefined, [{ id: 'h', status: 'paused' }])[3].done).toBe(false)
})

test('completed setup uses active terms, policy, active destination and delivery readiness', () => {
    const steps = activationSteps('a', {
        organizationId: 'a', activeMemberCount: 2,
        readinessProof: { counts: { activeWatchlistTermCount: 1 }, readiness: { organizationCanGenerateAlerts: true } },
    }, [{ id: 'h', status: 'active' }], [{ orgId: 'a', destinationId: 'h', ready: true, liveDeliveryEnabled: true }])
    const active = [{ id: 'h', status: 'active' }]
    const health = { orgId: 'b', destinationId: 'h', ready: true, liveDeliveryEnabled: true }
    expect(activationSteps('a', undefined, active, [health])[3].done).toBeUndefined()
    expect(activationSteps('a', undefined, active, [{ ...health, orgId: 'a', liveDeliveryEnabled: false }])[3].done).toBe(false)
    expect(steps.every(row => row.done)).toBe(true)
})

test('cohorts separate adjacent windows, exclude immature accounts and export only totals', () => {
    const now = Date.parse('2026-12-01T00:00:00Z')
    const ago = (days: number) => new Date(now - days * 86400000).toISOString()
    const org = { name: 'Private business', member_count: 3, status: 'active', created_at: ago(10), last_active_at: ago(3) }
    const data = [org, { ...org, created_at: ago(30) }, { ...org, created_at: ago(1) },
        { ...org, last_active_at: null }, { ...org, status: 'archived' }, { ...org, last_active_at: ago(-2) }]
    const current = cohort(data, now, 30)
    const prior = cohort(data, now, 30, 1)
    expect(current.created.length).toBe(4)
    expect(prior.created.length).toBe(1)
    expect(current.returned).toEqual([org])
    expect(current.quiet.length).toBe(1)
    expect(current.eligible).toBe(2)
    expect(percentage(0, 0)).toBe('—')
    expect(percentage(1, 2)).toBe('50%')
    expect(exportCohorts([current, prior])).not.toContain(org.name)
})

test('connector downloads contain only aggregate metrics, dates and no supplier text', async () => {
    const { reportExport } = await import('../src/app/dashboard/integrations/reportExport')
    const now = Date.parse('2026-12-12T00:00:00Z')
    const item = { id: 'private-id', severity: 'high', reviewState: 'new', firstSeenAt: '2026-12-11T00:00:00Z',
        matchedTerm: { kind: 'vendor', value: 'Secret vendor' } }
    const report = reportExport([item, item] as Parameters<typeof reportExport>[0], now, 7)
    expect(report.metrics.map(row => row.now)).toEqual([1, 1, 1])
    expect(report.end - report.start).toBe(7 * 86400000)
    expect(JSON.stringify(report)).not.toMatch(/private-id|Secret vendor/i)
    expect(() => reportExport(null as never, now, 30)).toThrow()
})
