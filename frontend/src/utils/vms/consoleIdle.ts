export function consoleIdleLimit(focused: boolean) {
    return (focused ? 4 : 2) * 60 * 60 * 1000
}

export function watchConsoleIdle(signal: AbortSignal, expire: () => void) {
    let last = Date.now()
    let focused = !document.hidden && document.hasFocus()
    let paused = false
    let timer: ReturnType<typeof setTimeout>
    function check() {
        if (paused || signal.aborted) return false
        const elapsed = Date.now() - last
        const previous = consoleIdleLimit(focused)
        focused = !document.hidden && document.hasFocus()
        const limit = consoleIdleLimit(focused)
        clearTimeout(timer)
        if (elapsed >= Math.min(previous, limit)) {
            paused = true
            expire()
            return false
        }
        timer = setTimeout(check, limit - elapsed)
        return true
    }
    function reset() {
        last = Date.now()
        paused = false
        check()
    }
    function activity(event: Event) {
        if (event.isTrusted && check()) reset()
    }
    for (const type of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart']) {
        window.addEventListener(type, activity, { signal, capture: true, passive: true })
    }
    for (const type of ['focus', 'blur', 'pageshow']) window.addEventListener(type, check, { signal })
    document.addEventListener('visibilitychange', check, { signal })
    signal.addEventListener('abort', () => clearTimeout(timer))
    check()
    return { check, reset }
}
