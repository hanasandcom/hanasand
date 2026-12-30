import { refreshClientSession } from '@/utils/auth/refreshClientSession'

type RecoverSessionInput = {
    authenticated: boolean
    disposed: () => boolean
    alreadyStarted: boolean
    start: () => void
    setInProgress: (value: boolean) => void
    setBlocked: (value: boolean) => void
    clearAuthTimeout: () => void
    setConnected: (value: boolean) => void
    setPending: (value: boolean) => void
    setNotice: (value: string | null) => void
    close: () => void
    scheduleReconnect: () => void
    redirectToSignIn: () => void
    onRefreshed: () => void
}

export function recoverWorkbenchSession(input: RecoverSessionInput) {
    if (input.alreadyStarted || input.disposed()) return
    if (!input.authenticated) {
        input.close()
        input.scheduleReconnect()
        return
    }
    input.start()
    input.setInProgress(true)
    input.setBlocked(true)
    input.clearAuthTimeout()
    input.setConnected(false)
    input.setPending(true)
    input.setNotice(null)
    void refreshClientSession().then(result => {
        if (input.disposed()) return
        input.setInProgress(false)
        input.setPending(false)
        if (result === 'expired') return input.redirectToSignIn()
        input.setBlocked(false)
        if (result === 'refreshed') input.onRefreshed()
        input.close()
        input.scheduleReconnect()
    })
}

export function isWorkbenchAuthenticationFailure(message: GptSocketMessage) {
    const detail = message.error || (message as GptSocketMessage & { message?: string }).message || ''
    return message.type === 'error' && /unauthori[sz]ed|invalid (?:session|token)|session (?:expired|invalid)/i.test(detail)
}
