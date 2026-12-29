// Page placeholders change height as PDF.js discovers the real dimensions.
// Anchor the citation until the reader takes control of the scroll position.
export function positionPdfCitation(scroll: HTMLElement, page: number) {
    const target = scroll.querySelector<HTMLElement>(`[data-pdf-page="${page}"]`)
    if (!target) return
    const controller = new AbortController()
    const { signal } = controller
    const align = () => {
        const top = target.offsetTop - scroll.offsetTop
        if (Math.abs(scroll.scrollTop - top) > 1) scroll.scrollTop = top
    }
    const observer = new ResizeObserver(align)
    const release = () => {
        controller.abort()
        observer.disconnect()
    }
    for (const event of ['wheel', 'pointerdown', 'touchstart', 'keydown']) {
        scroll.parentElement?.addEventListener(event, release, { signal, passive: true, capture: true })
    }
    scroll.addEventListener('scroll', align, { signal, passive: true })
    observer.observe(scroll)
    observer.observe(target.parentElement!)
    align()
    return release
}
