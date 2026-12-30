import { beforeEach, expect, mock, test } from 'bun:test'
import type { DwmWebhookDestinationRow } from '../../src/utils/dwm/webhookDestinationTypes.ts'
import { alert, orgId, ownerId } from '../fixtures/dwm-webhook-core-contracts.ts'

// Bun module mocks survive individual tests. Keep the transport doubles out of other suites.
if (process.env.HANASAND_DELIVERY_WORKER !== '1') {
    test('notification delivery with isolated SMTP and webhook transports', () => {
        const result = Bun.spawnSync([process.execPath, 'test', import.meta.path], {
            env: {
                NODE_ENV: 'test',
                HANASAND_DELIVERY_WORKER: '1',
                MAIL_SYSTEM_SENDER_PASSWORD: 'fixture',
                DWM_WEBHOOK_SECRET_KEY: 'test-only-key',
            },
        })
        if (result.exitCode !== 0) throw new Error(result.stderr.toString() + result.stdout.toString())
        expect(result.exitCode).toBe(0)
    })
} else {
    const recipient = 'owner@example.invalid'
    const slack = 'https://hooks.slack.com/services/team/channel/test-fixture'
    const discord = 'https://discord.com/api/webhooks/123456789/fixture'
    const notice = 'Monitoring alert · high severity\nhttps://hanasand.com/findings'
    let verified = true
    let rejectMail = false
    let status = 200
    const query = mock(async () => ({ rows: verified ? [{ email: recipient }] : [] }))
    const smtp = mock(async (message: unknown) => {
        if (!message) throw new Error('Missing message')
        if (rejectMail) throw new Error('private SMTP diagnostic')
        return { accepted: [recipient], messageId: 'fixture' }
    })
    const storeSentMessage = mock(async () => {})
    const postPublicWebhook = mock(async (endpoint: string, body: string) => {
        if (!endpoint || !body) throw new Error('Missing destination or body')
        return { status, body: '' }
    })
    mock.module('../../src/utils/db.ts', () => ({ default: query, withTransaction: () => { throw new Error('Unexpected write') } }))
    const refuseAdmin = () => { throw new Error('Unexpected provisioning') }
    mock.module('../../src/utils/mail/stalwartAdmin.ts', () => ({
        createPrincipal: refuseAdmin, findPrincipalByName: refuseAdmin, patchPrincipal: refuseAdmin,
    }))
    mock.module('../../src/utils/mail/config.ts', () => ({ mailConfig: { domain: 'example.invalid', systemSenderLocalPart: 'test' } }))
    mock.module('../../src/utils/mail/smtp.ts', () => ({ sendMailViaSmtp: smtp }))
    mock.module('../../src/utils/mail/jmap.ts', () => ({ storeSentMessage }))
    const transport = { ...await import('../../src/utils/dwm/webhookTransport.ts'), postPublicWebhook }
    mock.module('../../src/utils/dwm/webhookTransport.ts', () => transport)

    const { emailDestination } = await import('../../src/utils/dwm/alertChannels.ts')
    const { normalizeDwmWebhookDestinationInput } = await import('../../src/utils/dwm/webhookDestinationInput.ts')
    const { buildDwmAlertDeliveryPayload } = await import('../../src/utils/dwm/webhooks/alertDeliveryPayload.ts')
    const { canonicalJson } = await import('../../src/utils/dwm/customerOutputSafety.ts')
    const { sendDwmWebhookPayload } = await import('../../src/utils/dwm/webhooks/implementation/send-dwm-webhook-payload.ts')

    function send(endpointUrl: string) {
        const config = normalizeDwmWebhookDestinationInput({ orgId, endpointUrl, kind: endpointUrl === discord ? 'discord' : 'webhook' }, ownerId)
        const destination: DwmWebhookDestinationRow = {
            id: 'channel', owner_id: ownerId, org_id: orgId, created_by: ownerId, name: config.name,
            kind: config.kind, events: config.events, status: config.status,
            endpoint_encrypted: config.endpointEncrypted!, endpoint_hint: config.endpointHint!, endpoint_hash: config.endpointHash!,
            last_tested_at: null, last_test_status: null, last_test_error: null, last_test_http_status: null,
            last_delivery_at: null, created_at: alert.firstSeenAt, updated_at: alert.firstSeenAt,
        }
        const payload = buildDwmAlertDeliveryPayload({ alert, destination, eventType: 'dwm.alert.created' })
        return sendDwmWebhookPayload(destination, canonicalJson(payload), postPublicWebhook)
    }

    beforeEach(() => {
        verified = true
        rejectMail = false
        status = 200
        mock.clearAllMocks()
    })

    test('email resolves the verified owner and submits only the minimal notice', async () => {
        expect(await send(emailDestination)).toMatchObject({ status: 'delivered', responseStatus: 202 })
        expect(query).toHaveBeenCalledWith(expect.stringContaining('email_verified_at IS NOT NULL'), [ownerId])
        expect(smtp).toHaveBeenCalledTimes(1)
        expect(smtp.mock.calls[0][0]).toMatchObject({ to: [{ email: recipient }], subject: 'Hanasand monitoring', textBody: notice })
        expect(storeSentMessage).toHaveBeenCalledTimes(1)
        expect(postPublicWebhook).not.toHaveBeenCalled()
    })

    test('unverified owners cannot receive email', async () => {
        verified = false
        expect((await send(emailDestination)).status).toBe('failed')
        expect(smtp).not.toHaveBeenCalled()
        expect(postPublicWebhook).not.toHaveBeenCalled()
    })

    test('SMTP failure hides provider diagnostics and skips the sent copy', async () => {
        rejectMail = true
        const result = await send(emailDestination)
        expect(smtp).toHaveBeenCalledTimes(1)
        expect(result.status).toBe('failed')
        expect(JSON.stringify(result)).not.toContain('private SMTP diagnostic')
        expect(storeSentMessage).not.toHaveBeenCalled()
    })

    test('Slack receives a minimal notice without link previews', async () => {
        expect((await send(slack)).status).toBe('delivered')
        expect(postPublicWebhook).toHaveBeenCalledTimes(1)
        const [endpoint, body] = postPublicWebhook.mock.calls[0]
        expect(endpoint).toBe(slack)
        expect(JSON.parse(body)).toEqual({ text: notice, unfurl_links: false })
        expect(smtp).not.toHaveBeenCalled()
    })

    test('Slack rate limits propagate as failed attempts', async () => {
        status = 429
        expect(await send(slack)).toMatchObject({ status: 'failed', responseStatus: 429 })
    })

    test('Discord receives the alert embed with mentions disabled', async () => {
        status = 204
        expect((await send(discord)).status).toBe('delivered')
        expect(postPublicWebhook).toHaveBeenCalledTimes(1)
        const [endpoint, body] = postPublicWebhook.mock.calls[0]
        expect(endpoint).toBe(discord)
        const payload = JSON.parse(body)
        expect(payload.allowed_mentions).toEqual({ parse: [] })
        expect(payload.embeds[0].title).toBe(alert.title)
        expect(payload._hanasand.alert.severity).toBe(alert.severity)
        expect(smtp).not.toHaveBeenCalled()
    })
}
