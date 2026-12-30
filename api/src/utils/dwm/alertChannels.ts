export const emailDestination = 'https://hanasand.com/alerts/inbox'

export function isSlackDestination(endpoint: string) {
    const url = new URL(endpoint)
    return url.origin === 'https://hooks.slack.com' && /^\/services\/[\w-]+\/[\w-]+\/[\w-]+$/.test(url.pathname)
}

export function notificationText(body: string) {
    const payload = JSON.parse(body)
    const context = payload?._hanasand ?? payload
    const severity = String(context?.alert?.severity).toLowerCase()
    const label = ['critical','high','medium','low'].includes(severity) ? severity + ' severity' : 'review requested'
    const event = context?.delivery?.eventType === 'dwm.alert.test' ? 'Test notification' : 'Monitoring alert'
    return `${event} · ${label}\nhttps://hanasand.com/findings`
}
