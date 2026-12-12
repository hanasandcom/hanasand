export type AiDeviceContext = {
    browser: string
    operatingSystem: string
    operatingSystemVersion: string | null
    screen: string
    sessionDuration: string
}

export async function getAiDeviceContext(): Promise<AiDeviceContext | null> {
    if (typeof navigator === 'undefined' || typeof window === 'undefined') return null
    const nav = navigator as Navigator & {
        userAgentData?: {
            brands?: Array<{ brand: string, version: string }>
            platform?: string
            getHighEntropyValues?: (hints: string[]) => Promise<{ platformVersion?: string, fullVersionList?: Array<{ brand: string, version: string }> }>
        }
    }
    const hints = nav.userAgentData
    let platformVersion: string | null = null
    let browser = hints?.brands?.find(item => !/not.?a.?brand/i.test(item.brand))?.brand || browserFromUserAgent(navigator.userAgent)
    if (hints?.getHighEntropyValues) {
        try {
            const values = await hints.getHighEntropyValues(['platformVersion', 'fullVersionList'])
            platformVersion = values.platformVersion || null
            browser = values.fullVersionList?.find(item => !/not.?a.?brand/i.test(item.brand))?.brand || browser
        } catch { /* Browser privacy settings may withhold high-entropy hints. */ }
    }
    let sessionStartedAt: number | null = null
    try {
        const key = 'hanasand.site-session-started-at.v1'
        const existing = Number(window.sessionStorage.getItem(key))
        sessionStartedAt = Number.isFinite(existing) && existing > 0 ? existing : Date.now()
        if (!existing) window.sessionStorage.setItem(key, String(sessionStartedAt))
    } catch { /* Private browsing may block session storage. */ }
    const operatingSystem = hints?.platform || operatingSystemFromUserAgent(navigator.userAgent, navigator.platform)
    return {
        browser,
        operatingSystem,
        operatingSystemVersion: platformVersion,
        screen: `${window.screen.width} × ${window.screen.height} CSS px`,
        sessionDuration: sessionStartedAt ? formatDuration(Date.now() - sessionStartedAt) : 'unavailable',
    }
}

function browserFromUserAgent(ua: string) {
    if (/Edg\//.test(ua)) return 'Microsoft Edge'
    if (/Firefox\//.test(ua)) return 'Firefox'
    if (/Chrome\//.test(ua)) return 'Chrome'
    if (/Safari\//.test(ua)) return 'Safari'
    return 'Unknown browser'
}

function operatingSystemFromUserAgent(ua: string, platform: string) {
    if (/Windows/i.test(ua) || /Win/i.test(platform)) return 'Windows'
    if (/Android/i.test(ua)) return 'Android'
    if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS'
    if (/Mac OS X/i.test(ua) || /Mac/i.test(platform)) return 'macOS'
    if (/Linux/i.test(ua) || /Linux/i.test(platform)) return 'Linux'
    return platform || 'Unknown operating system'
}

function formatDuration(milliseconds: number) {
    const minutes = Math.floor(Math.max(0, milliseconds) / 60_000)
    const hours = Math.floor(minutes / 60)
    const days = Math.floor(hours / 24)
    if (days) return `${days}d ${hours % 24}h`
    if (hours) return `${hours}h ${minutes % 60}m`
    return `${minutes}m`
}
