import config from '#constants'
import run from '#db'

type SyncUserCertificatesToVmProps = {
    vmName: string
    userIds: string[]
}

type InternalSyncResponse = {
    username: string
    received: number
    added: number
    total: number
}

export default async function syncUserCertificatesToVm({ vmName, userIds }: SyncUserCertificatesToVmProps) {
    const normalizedUserIds = [...new Set(
        userIds
            .map((userId) => userId.trim())
            .filter(Boolean)
    )]

    if (!normalizedUserIds.length) {
        return { ok: true, received: 0, added: 0, total: 0, certificates: [] as string[] }
    }

    if ((await run('SELECT name FROM vms WHERE name = $1 AND deleted_at IS NOT NULL', [vmName])).rows.length) throw new Error('This VM is scheduled for deletion.')

    const result = await run(`
        SELECT DISTINCT c.public_key
        FROM certificates c
        JOIN user_certificates uc ON uc.certificate_id = c.id
        WHERE uc.user_id = ANY($1::text[]) AND vm_user_can_manage($2, uc.user_id)
    `, [normalizedUserIds, vmName])

    const certificates = result.rows
        .map((row) => String(row.public_key || '').trim())
        .filter(Boolean)

    if (!certificates.length) {
        return { ok: true, received: 0, added: 0, total: 0, certificates }
    }

    // The public web proxy expects a browser session. The VM service authenticates the server token directly.
    const base = config.internal_api === 'https://internal.hanasand.com/api' ? 'http://internal:8200/api' : config.internal_api
    const response = await fetch(`${base}/vm/${encodeURIComponent(vmName)}/authorized-keys`, {
        method: 'POST',
        signal: AbortSignal.timeout(15000),
        headers: {
            'Authorization': `Bearer ${encodeURIComponent(config.vm_api_token || '')}`,
            'Content-Type': 'application/json',
            'User-Agent': 'hanasand_internal',
        },
        body: JSON.stringify({
            keys: certificates,
        }),
    })

    const text = await response.text()
    const payload = text ? JSON.parse(text) as Partial<InternalSyncResponse> & { error?: string } : {}

    if (!response.ok) {
        throw new Error(payload.error || `Unable to synchronize certificates to VM ${vmName}.`)
    }

    return {
        ok: true,
        received: payload.received ?? certificates.length,
        added: payload.added ?? 0,
        total: payload.total ?? certificates.length,
        certificates,
    }
}
