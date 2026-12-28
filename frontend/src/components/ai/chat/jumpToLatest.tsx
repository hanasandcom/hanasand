import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { ArrowDown } from 'lucide-react'

export function JumpToLatest({ container, conversationId, showAfterPixels }: {
    container: RefObject<HTMLDivElement | null>
    conversationId?: string
    showAfterPixels?: number
}) {
    const [visible, setVisible] = useState(false)
    const animation = useRef<number | null>(null)
    useLayoutEffect(() => {
        const node = container.current
        if (!node) return
        let following = true
        let previousTop = node.scrollTop
        let distance = 0
        let threshold = 0
        setVisible(false)
        const measure = () => {
            const top = Math.max(0, node.scrollTop)
            // A pending scroll event can arrive after another chunk grew the reply.
            // Only movement away from the bottom should suspend following.
            if (Math.round(top) >= node.scrollHeight - node.clientHeight) following = true
            else if (top < previousTop) following = false
            distance = following ? 0 : Math.max(0, distance + previousTop - top)
            previousTop = top
            setVisible(distance > 0 && distance >= threshold)
        }
        const resize = () => {
            if (following && animation.current === null) node.scrollTop = node.scrollHeight
            // Layout changes and automatic positioning don't count as reading back.
            previousTop = node.scrollTop
            const thirdLast = node.firstElementChild?.querySelector(':scope > article:nth-last-of-type(3)')
            const height = thirdLast
                ? node.getBoundingClientRect().top + node.scrollHeight - node.scrollTop - thirdLast.getBoundingClientRect().top
                : node.clientHeight
            // A single long answer can span several screens.
            threshold = showAfterPixels ?? Math.min(node.clientHeight, Math.max(120, height))
            if (Math.round(previousTop) >= node.scrollHeight - node.clientHeight) {
                following = true
                distance = 0
                setVisible(false)
            }
        }
        const cancelScroll = () => {
            if (animation.current !== null) cancelAnimationFrame(animation.current)
            animation.current = null
        }
        const interrupts = ['wheel', 'touchstart', 'pointerdown', 'keydown']
        interrupts.forEach(event => node.addEventListener(event, cancelScroll, { passive: true }))
        resize()
        node.addEventListener('scroll', measure, { passive: true })
        const observer = new ResizeObserver(resize)
        observer.observe(node)
        if (node.firstElementChild) observer.observe(node.firstElementChild)
        return () => {
            cancelScroll()
            interrupts.forEach(event => node.removeEventListener(event, cancelScroll))
            node.removeEventListener('scroll', measure)
            observer.disconnect()
        }
    }, [container, conversationId, showAfterPixels])

    if (!visible) return null
    return <button type='button' aria-label='Jump to latest message' title='Jump to latest message'
        onClick={() => {
            const node = container.current
            if (!node || animation.current !== null) return
            if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
                node.scrollTop = node.scrollHeight
                return
            }
            const start = node.scrollTop
            const startedAt = performance.now()
            const step = (now: number) => {
                const progress = Math.min(1, Math.max(0, now - startedAt) / 360)
                // Track the latest message as streamed text changes its height.
                const bottom = node.scrollHeight - node.clientHeight
                node.scrollTop = start + (bottom - start) * (1 - (1 - progress) ** 3)
                animation.current = progress < 1 ? requestAnimationFrame(step) : null
            }
            animation.current = requestAnimationFrame(step)
        }}
        className='absolute bottom-3 left-1/2 z-10 flex size-9 -translate-x-1/2 items-center justify-center
            rounded-full border border-ui-border bg-ui-raised text-ui-text shadow-lg hover:border-current
            focus-visible:ring-2 focus-visible:ring-current'>
        <ArrowDown size={17} aria-hidden='true' />
    </button>
}
