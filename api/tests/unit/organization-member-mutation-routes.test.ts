import { beforeEach, expect, test } from 'bun:test'
import { app, resetOrganizationRolePermissionsFixture, state } from '../fixtures/organization-role-permissions-harness.ts'

beforeEach(resetOrganizationRolePermissionsFixture)

test('member role receipt uses the watchlist handler policy for readers and editors', async () => {
    state.role = 'owner'
    const response = await app.inject({
        method: 'PATCH',
        url: '/org/org/members/teammate/role',
        payload: { role: 'content', reason: 'Grant watchlist access.' },
    })

    expect(response.statusCode).toBe(200)
    const receipt = response.json().roleChange.consumerVisibilityReceipt
    expect(receipt.before).toEqual({
        role: 'reader',
        canReadSharedWatchlists: true,
        canExportAlertTerms: false,
        canMutateSharedWatchlists: false,
        canAssignCases: false,
        canDryRunWebhookDelivery: false,
        canReadWebhookDeliverySummary: true,
    })
    expect(receipt.after).toEqual({
        role: 'content',
        canReadSharedWatchlists: true,
        canExportAlertTerms: false,
        canMutateSharedWatchlists: true,
        canAssignCases: false,
        canDryRunWebhookDelivery: false,
        canReadWebhookDeliverySummary: true,
    })
    expect(receipt.downstreamReadinessReceipt.before).toEqual({
        sharedWatchlistReadReady: true,
        alertGenerationExportReady: false,
        watchlistMutationReady: false,
        caseAssignmentReady: false,
        webhookDeliveryReady: false,
        deliverySummaryReady: true,
    })
    expect(receipt.downstreamReadinessReceipt.after).toEqual({
        sharedWatchlistReadReady: true,
        alertGenerationExportReady: false,
        watchlistMutationReady: true,
        caseAssignmentReady: false,
        webhookDeliveryReady: false,
        deliverySummaryReady: true,
    })
    expect(receipt.downstreamReadinessReceipt.roleGates.mutateWatchlists).toEqual(['owner', 'admin', 'content'])
})
test('member mutations lock user rows in stable order before the organization row', async () => {
    state.role = 'owner'
    const responses = [
        await app.inject({ method: 'PATCH', url: '/org/org/members/a-target/role', payload: { role: 'content', reason: 'Grant access.' } }),
        await app.inject({ method: 'DELETE', url: '/org/org/members/a-target' }),
        await app.inject({ method: 'POST', url: '/org/org/ownership-transfer', payload: { targetUserId: 'a-target', reason: 'Transfer ownership.' } }),
    ]

    expect(responses.map(response => response.statusCode)).toEqual([200, 200, 200])
    expect(responses[0].json().roleChange).toMatchObject({ previousRole: 'reader', newRole: 'content' })
    expect(responses[1].json().memberRemovalCleanup).toMatchObject({
        targetUserId: 'a-target',
        noOrphanedInviteTokens: true,
        consumerAccessRevocation: { blockerCode: 'member_revoked' },
    })
    expect(responses[2].json().transfer).toEqual({
        organizationId: 'org',
        previousOwnerId: 'actor',
        newOwnerId: 'a-target',
        reason: 'Transfer ownership.',
    })
    const userLocks = state.statements.flatMap((statement, index) => statement.sql.includes('FROM users WHERE id = ANY($1::text[]) ORDER BY id FOR UPDATE') ? [index] : [])
    const organizationLocks = state.statements.flatMap((statement, index) => statement.sql === 'SELECT id FROM organizations WHERE id = $1 FOR UPDATE' ? [index] : [])

    expect(userLocks).toHaveLength(3)
    expect(organizationLocks).toHaveLength(3)
    userLocks.forEach((userLock, index) => {
        expect(organizationLocks[index]).toBe(userLock + 1)
        expect(state.statements[userLock].params).toEqual([['a-target', 'actor']])
        expect(state.statements[organizationLocks[index]].params).toEqual(['org'])
    })
})
test('member role changes revalidate the actor membership after locking', async () => {
    state.role = 'owner'
    state.removeActorMembershipAfterMemberLock = true

    const response = await app.inject({
        method: 'PATCH',
        url: '/org/org/members/a-target/role',
        payload: { role: 'content', reason: 'Grant access.' },
    })

    expect(response.statusCode).toBe(404)
    expect(response.json()).toEqual({ error: 'Organization not found.' })
    expect(state.actorMembershipStatus).toBe('removed')
    expect(state.statements.some(statement => statement.sql.startsWith('SELECT id FROM users WHERE id = ANY($1::text[]) ORDER BY id FOR UPDATE'))).toBe(true)
    expect(state.writes).toHaveLength(0)
})

test('member mutation permission denials preserve preflight audit context', async () => {
    state.role = 'member'
    const roleResponse = await app.inject({
        method: 'PATCH',
        url: '/org/org/members/teammate/role',
        payload: { role: 'content', requestId: 'role-request', reason: 'Denied promotion.' },
    })
    expect(roleResponse.statusCode).toBe(403)
    expect(roleResponse.json()).toMatchObject({
        error: 'Only organization owners and admins can update member roles.',
        memberMutationDenial: {
            actorRole: 'member', targetRole: 'reader', requestedRole: 'content',
            action: 'change_member_role', requestId: 'role-request', reason: 'Denied promotion.',
        },
    })
    expect(state.serviceLogs.at(-1)?.metadata).toMatchObject({
        requestId: 'role-request', targetUserId: 'teammate', actorRole: 'member',
        targetRole: 'reader', action: 'change_member_role', requestedRole: 'content', reason: 'Denied promotion.',
    })

    state.serviceLogs.length = 0
    const removalResponse = await app.inject({
        method: 'DELETE',
        url: '/org/org/members/teammate',
        headers: { 'x-request-id': 'remove-request' },
    })
    expect(removalResponse.statusCode).toBe(403)
    expect(removalResponse.json()).toMatchObject({
        error: 'Only organization owners and admins can remove members.',
        memberMutationDenial: {
            actorRole: 'member', targetRole: 'reader', action: 'remove_member', requestId: 'remove-request',
        },
    })
    expect(state.serviceLogs.at(-1)?.metadata).toMatchObject({
        requestId: 'remove-request', targetUserId: 'teammate', actorRole: 'member',
        targetRole: 'reader', action: 'remove_member',
    })
})

test('member mutation permission denials after locking use locked roles and do not emit preflight audit events', async () => {
    state.role = 'owner'
    state.changeActorRoleAfterMemberLock = true
    const roleResponse = await app.inject({
        method: 'PATCH',
        url: '/org/org/members/teammate/role',
        payload: { role: 'content', requestId: 'locked-role-request', reason: 'Denied promotion.' },
    })
    expect(roleResponse.statusCode).toBe(403)
    expect(roleResponse.json().memberMutationDenial).toMatchObject({
        actorRole: 'member', targetRole: 'reader', requestedRole: 'content',
        action: 'change_member_role', requestId: 'locked-role-request',
    })
    expect(state.serviceLogs).toHaveLength(0)

    state.role = 'owner'
    state.changeActorRoleAfterMemberLock = true
    const removalResponse = await app.inject({
        method: 'DELETE',
        url: '/org/org/members/teammate',
        headers: { 'x-request-id': 'locked-remove-request' },
    })
    expect(removalResponse.statusCode).toBe(403)
    expect(removalResponse.json().memberMutationDenial).toMatchObject({
        actorRole: 'member', targetRole: 'reader', action: 'remove_member', requestId: 'locked-remove-request',
    })
    expect(state.serviceLogs).toHaveLength(0)
})
