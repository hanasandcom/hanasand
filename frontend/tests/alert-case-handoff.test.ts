import { expect, test } from 'bun:test'
import { createCaseFromAlert } from '../src/app/dashboard/cases/alertCaseHandoff'

test('alert case handoff keeps organization context and returns the linked case id', async () => {
    let call: { path: string, init?: RequestInit } | undefined
    const send: typeof fetch = async (input, init) => {
        call = { path: String(input), init }
        return Response.json({ alertCaseHandoff: { caseId: 'case-42' } })
    }
    const caseId = await createCaseFromAlert('alert/42', {
        tenantId: 'org-1', organizationId: 'org-1', note: 'Review the source evidence.', idempotencyKey: 'request-1',
    }, send)
    expect(caseId).toBe('case-42')
    expect(call?.path).toBe('/api/findings/alerts/alert%2F42/case-handoff')
    expect(JSON.parse(String(call?.init?.body))).toEqual({
        tenantId: 'org-1', organizationId: 'org-1', note: 'Review the source evidence.',
        idempotencyKey: 'request-1', actor: 'dashboard',
    })
})

test('alert case handoff exposes upstream failure without losing the draft', async () => {
    const send: typeof fetch = async () => Response.json({ error: 'Alert is not available in this organization.' }, { status: 403 })
    await expect(createCaseFromAlert('alert-42', { note: 'Review.', idempotencyKey: 'request-2' }, send))
        .rejects.toThrow('Alert is not available in this organization.')
})
