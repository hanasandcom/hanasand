type AlertCaseInput = { tenantId?: string, organizationId?: string, note: string, idempotencyKey: string }

export async function createCaseFromAlert(alertId: string, input: AlertCaseInput, send: typeof fetch = fetch) {
    const response = await send(`/api/findings/alerts/${encodeURIComponent(alertId)}/case-handoff`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...input, actor: 'dashboard' }),
    })
    const payload = await response.json().catch(() => null) as {
        case?: { id?: unknown }, alertCaseHandoff?: { caseId?: unknown }, error?: unknown
    } | null
    if (!response.ok) throw new Error(typeof payload?.error === 'string' ? payload.error : 'Could not create the case. Please retry.')
    const caseId = typeof payload?.case?.id === 'string' ? payload.case.id : payload?.alertCaseHandoff?.caseId
    if (typeof caseId !== 'string' || !caseId) throw new Error('The server did not return a case. Please retry.')
    return caseId
}
