export async function openVmTerminal(element: () => HTMLDivElement | null) {
    const [{ Terminal }, { FitAddon }] = await Promise.all([
        import('@xterm/xterm'),
        import('@xterm/addon-fit'),
    ])
    const target = element()
    if (!target) return
    const palette = getComputedStyle(document.documentElement)
    const terminal = new Terminal({
        cursorBlink: true,
        fontSize: 14,
        scrollback: 5000,
        theme: {
            background: palette.getPropertyValue('--ui-canvas').trim(),
            foreground: palette.getPropertyValue('--ui-text').trim(),
            cursor: palette.getPropertyValue('--ui-primary').trim(),
            selectionBackground: palette.getPropertyValue('--ui-selection').trim(),
        },
    })
    const fit = new FitAddon()
    terminal.loadAddon(fit)
    terminal.open(target)
    const selection = terminal.onSelectionChange(() => {
        const textarea = terminal.textarea
        if (!textarea) return
        textarea.value = terminal.getSelection()
        textarea.setSelectionRange(0, textarea.value.length)
    })
    return { terminal, fit, selection }
}

export function bindVmTerminal(
    opened: NonNullable<Awaited<ReturnType<typeof openVmTerminal>>>,
    element: HTMLDivElement,
    connected: () => WebSocket | undefined,
    alive: () => boolean,
    setStatus: (value: string) => void,
) {
    const { terminal, fit, selection } = opened
    terminal.attachCustomKeyEventHandler(event => {
        const copy = event.key.toLowerCase() === 'c' && !event.altKey
            && (event.metaKey || (event.ctrlKey && event.shiftKey))
        if (!copy || !terminal.hasSelection()) return true
        if (event.type === 'keydown') {
            event.preventDefault()
            if (!document.execCommand('copy')) {
                setStatus('Could not copy. Use the terminal’s right-click menu to try again.')
            }
        }
        return false
    })
    let followOutput = true
    let pendingWrites = 0
    const scroll = terminal.onScroll(position => {
        if (!pendingWrites) followOutput = position >= terminal.buffer.active.baseY
    })
    const stopFollowing = (event: WheelEvent) => {
        if (event.deltaY < 0) followOutput = false
    }
    const terminalElement = element
    terminalElement.addEventListener('wheel', stopFollowing, { passive: true })
    let lastWidth = 0
    let lastHeight = 0
    const sendSize = () => {
        if (!alive()) return
        const following = followOutput
        if (!element.clientWidth || !element.clientHeight) return
        fit.fit()
        lastWidth = element.clientWidth
        lastHeight = element.clientHeight
        followOutput = following
        if (following) terminal.scrollToBottom()
        const socket = connected()
        if (socket?.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: 'resize', cols: terminal.cols, rows: terminal.rows }))
        }
    }
    // Coalesce panel transitions. Reflowing every intermediate width can leave
    // the terminal showing the old status line while tmux is resizing.
    let resizeTimer: ReturnType<typeof setTimeout>
    const scheduleFit = () => {
        clearTimeout(resizeTimer)
        resizeTimer = setTimeout(sendSize, 80)
    }
    const observer = new ResizeObserver(scheduleFit)
    window.addEventListener('resize', scheduleFit)
    window.addEventListener('focus', scheduleFit)
    element.addEventListener('focusin', scheduleFit)
    observer.observe(element)
    const input = terminal.onData(data => {
        followOutput = true
        if (element.clientWidth !== lastWidth || element.clientHeight !== lastHeight) sendSize()
        const socket = connected()
        if (socket?.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: 'input', data }))
        }
    })
    const dispose = () => {
        clearTimeout(resizeTimer)
        observer.disconnect()
        window.removeEventListener('resize', scheduleFit)
        window.removeEventListener('focus', scheduleFit)
        element.removeEventListener('focusin', scheduleFit)
        terminalElement.removeEventListener('wheel', stopFollowing)
        input.dispose()
        selection.dispose()
        scroll.dispose()
        terminal.dispose()
    }
    const write = (data: string) => {
        pendingWrites++
        terminal.write(data, () => {
            if (alive() && followOutput) terminal.scrollToBottom()
            pendingWrites--
        })
    }
    return { terminal, sendSize, write, dispose }
}
