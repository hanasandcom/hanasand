type Browser = NonNullable<GptSocketMessage['browser']>
type File = NonNullable<Browser['download']>

export type BrowserControls = Pick<Browser, 'paused' | 'activity' | 'approval'> & { downloads?: File[] }

function downloads(previous: File[] | undefined, file: File | undefined) {
    if (!file || typeof file.data !== 'string' || typeof file.name !== 'string') return previous
    const mimeType = file.mimeType ?? 'text/plain'
    const suffix = new Map([['text/plain', '.txt'], ['application/pdf', '.pdf'], ['image/png', '.png'], ['image/jpeg', '.jpg']]).get(mimeType)
    const limit = mimeType === 'text/plain' ? 32768 : 524288
    if (!suffix || file.data.length > Math.ceil(limit / 3) * 4 || !/^[a-zA-Z0-9+/]*={0,2}$/.test(file.data)) return previous
    try {
        const decoded = atob(file.data)
        if (decoded.length > limit) return previous
        if (mimeType === 'text/plain') {
            if (decoded.includes('\0')) return previous
            new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(decoded, c => c.charCodeAt(0)))
        } else if (mimeType === 'application/pdf' ? !decoded.startsWith('%PDF-')
            : mimeType === 'image/png' ? !decoded.startsWith('\x89PNG\r\n\x1a\n') : !decoded.startsWith('\xff\xd8\xff')) return previous
    } catch { return previous }
    const stem = file.name.replace(/[^\p{L}\p{N}_. -]/gu, '_').replace(/^\.+|\.(txt|pdf|png|jpe?g)$/gi, '').trim().slice(0, 96)
    const name = (stem || 'download') + suffix
    if (previous?.some(item => item.name === name && item.data === file.data)) return previous
    return [...(previous || []).slice(-4), { name, data: file.data, mimeType }]
}

export function browserControls(browser: Browser, previous?: BrowserControls): BrowserControls {
    const { activity, approval } = browser
    const paused = browser.paused === true
    const valid = approval && !paused && browser.state === 'live'
        && typeof approval.id === 'string' && approval.id.length > 0 && approval.id.length <= 180
        && typeof approval.host === 'string' && approval.host && approval.host === browser.host
        && typeof approval.label === 'string' && approval.label.length <= 2048
        && (approval.action === 'click' || (approval.action === 'type' && typeof approval.text === 'string' && approval.text.length <= 4096))
    return {
        paused,
        activity: typeof activity === 'string' ? activity.slice(0, 160) : undefined,
        approval: valid ? approval : undefined,
        downloads: downloads(previous?.downloads, browser.download),
    }
}
