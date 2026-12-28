// Keep the native modal and focus trap alive through the exit animation.
export function closePreview(dialog: HTMLDialogElement | null) {
    if (!dialog?.open || dialog.dataset.closing) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !dialog.animate) return dialog.close()
    dialog.dataset.closing = 'true'
    const exit = dialog.animate([{ opacity: 0, transform: 'translateY(8px) scale(.97)' }],
        { duration: 150, easing: 'ease-in', fill: 'forwards' })
    exit.onfinish = () => {
        delete dialog.dataset.closing
        dialog.close()
        exit.cancel()
    }
}
