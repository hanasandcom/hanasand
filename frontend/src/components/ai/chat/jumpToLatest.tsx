import { useLayoutEffect, useState, type RefObject } from 'react'
import { ArrowDown } from 'lucide-react'

export function JumpToLatest({ container, conversationId }: {
    container: RefObject<HTMLDivElement | null>
    conversationId?: string
}) {
    const [visible, setVisible] = useState(false)
    useLayoutEffect(() => {
        const node = container.current
        if (!node) return
        let following = true
        const measure = () => {
            // Scroll heights are integers, but scrollTop can be fractional.
            following = Math.round(node.scrollTop) >= node.scrollHeight - node.clientHeight
            setVisible(!following)
        }
        const resize = () => {
            if (following) {
                const card = node.querySelector('article:last-child [data-visualization]')
                node.scrollTop = card && card.clientHeight > node.clientHeight - 32
                    ? node.scrollTop + card.getBoundingClientRect().top - node.getBoundingClientRect().top - 16
                    : node.scrollHeight
            }
            measure()
        }
        resize()
        node.addEventListener('scroll', measure, { passive: true })
        const observer = new ResizeObserver(resize)
        observer.observe(node)
        if (node.firstElementChild) observer.observe(node.firstElementChild)
        return () => {
            node.removeEventListener('scroll', measure)
            observer.disconnect()
        }
    }, [container, conversationId])

    if (!visible) return null
    return <button type='button' aria-label='Jump to latest message' title='Jump to latest message'
        onClick={() => {
            const node = container.current
            if (node) node.scrollTop = node.scrollHeight
        }}
        className='absolute bottom-3 left-1/2 z-10 flex size-9 -translate-x-1/2 items-center justify-center
            rounded-full border border-ui-border bg-ui-raised text-ui-text shadow-lg hover:border-current
            focus-visible:ring-2 focus-visible:ring-current'>
        <ArrowDown size={17} aria-hidden='true' />
    </button>
}
