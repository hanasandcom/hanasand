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
