import { expect, test } from 'bun:test'
import { isSlackDestination, notificationText } from '../../src/utils/dwm/alertChannels.ts'
import { redactWebhookEndpoint } from '../../src/utils/dwm/webhookDestinationInput.ts'
import { redactDeliveryEvidenceText } from '../../src/utils/dwm/webhookDeliveryUtilities.ts'

test('Slack targets are exact and their credentials are hidden', () => {
    const url = 'https://hooks.slack.com/services/team/channel/confidential'
    expect(isSlackDestination(url)).toBe(true)
    expect(isSlackDestination(url.replace('.com/', '.com.example/'))).toBe(false)
    expect(redactWebhookEndpoint(url)).not.toContain('confidential')
    expect(redactDeliveryEvidenceText('Failed '+url)).not.toContain('confidential')
})
test('channel notifications exclude evidence and user controlled markup', () => {
    const body = JSON.stringify({alert:{title:'private',severity:'high'},delivery:{eventType:'dwm.alert.test'}})
    expect(notificationText(body)).toBe('Test notification · high severity\nhttps://hanasand.com/findings')
    expect(notificationText('{"alert":{"severity":"@everyone"}}')).not.toContain('@everyone')
})
