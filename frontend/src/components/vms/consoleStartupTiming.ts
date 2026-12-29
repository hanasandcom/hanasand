export const STARTUP_PWD_MARKER = '__HANASAND_STARTUP_PWD_OK__'

export type ProjectStartupTiming = {
    consoleReadyAt?: string
    createToConsoleReadyMs?: number
    readyCount?: number
    reconnectCount?: number
    lastReconnectAt?: string
    lastReconnectMs?: number
    pwdProbeSentAt?: string
    pwdVerifiedAt?: string
    createToPwdMs?: number
    pwdVerified?: boolean
    setupPath?: 'warm' | 'cold' | 'unknown'
}

export function elapsedSince(startedAt: string | undefined, endedAt: number) {
    if (!startedAt) return undefined
    const start = Date.parse(startedAt)
    return Number.isFinite(start) ? Math.max(0, endedAt - start) : undefined
}

export function startupPathFromStages(stages: string[]): ProjectStartupTiming['setupPath'] {
    if (stages.includes('Syncing workspace files')) return 'warm'
    if (stages.includes('Looking up preview address')) return 'cold'
    return 'unknown'
}

export function containsStartupPwdMarker(output: string) {
    const lines = output.split('\n')
    return lines.some((line, index) => line.trim() === STARTUP_PWD_MARKER && lines[index - 1]?.trim().startsWith('/'))
}

export type StartupMeasurementOptions = {
    provisioning?: boolean
    createStartedAt?: string
    hasConsoleReady?: boolean
    verifyPwd?: boolean
    reconnectAttempt?: number
    priorReadyCount?: number
    priorReconnectCount?: number
    onTiming?: (timing: ProjectStartupTiming) => void
}

export class ConsoleStartupProbe {
    private outputBuffer = ''
    private sentAt: number | undefined
    private attempted = false
    private timer: ReturnType<typeof setTimeout> | undefined

    ready(options: StartupMeasurementOptions | undefined, readyAt: number, connectStartedAt: number,
        attempt: number, readyCount: number, socket?: WebSocket) {
        const reconnectCount = Math.max(options?.priorReconnectCount || 0, options?.reconnectAttempt || 0)
            + Math.max(0, attempt - 1)
        const cumulativeReadyCount = (options?.priorReadyCount || 0) + readyCount
        const reconnectTiming = reconnectCount ? {
            lastReconnectAt: new Date(readyAt).toISOString(), lastReconnectMs: readyAt - connectStartedAt,
        } : {}
        if (readyCount === 1 && !options?.hasConsoleReady) {
            options?.onTiming?.({
                consoleReadyAt: new Date(readyAt).toISOString(),
                createToConsoleReadyMs: elapsedSince(options?.createStartedAt, readyAt),
                readyCount: cumulativeReadyCount,
                reconnectCount,
                ...reconnectTiming,
            })
        } else {
            options?.onTiming?.({
                readyCount: cumulativeReadyCount,
                reconnectCount,
                ...reconnectTiming,
            })
        }
        if (!options?.verifyPwd || this.attempted || socket?.readyState !== WebSocket.OPEN) return
        this.attempted = true
        this.sentAt = Date.now()
        this.outputBuffer = ''
        options.onTiming?.({ pwdProbeSentAt: new Date(this.sentAt).toISOString(), pwdVerified: false })
        socket.send(JSON.stringify({ type: 'input', data: `pwd && printf '${STARTUP_PWD_MARKER}\\n'\n` }))
        this.timer = setTimeout(() => {
            if (this.sentAt === undefined) return
            this.sentAt = undefined
            options.onTiming?.({ pwdVerified: false })
        }, 10000)
    }

    output(data: unknown, options: StartupMeasurementOptions | undefined) {
        if (this.sentAt === undefined || !options) return
        this.outputBuffer = (this.outputBuffer + String(data || '')).slice(-4096)
        if (!containsStartupPwdMarker(this.outputBuffer)) return
        const verifiedAt = Date.now()
        clearTimeout(this.timer)
        this.sentAt = undefined
        options.onTiming?.({
            pwdVerified: true,
            pwdVerifiedAt: new Date(verifiedAt).toISOString(),
            createToPwdMs: elapsedSince(options.createStartedAt, verifiedAt),
        })
        this.outputBuffer = ''
    }

    dispose() {
        clearTimeout(this.timer)
        this.sentAt = undefined
        this.outputBuffer = ''
    }
}
