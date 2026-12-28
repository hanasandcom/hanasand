import { useEffect, useRef } from 'react'

export function ScrollingChatTitle({ title }: { title: string }) {
    const viewport = useRef<HTMLSpanElement>(null)
    useEffect(() => {
        const box = viewport.current!
        const label = box.firstElementChild as HTMLElement
        const reduced = matchMedia('(prefers-reduced-motion: reduce)')
        let motion: Animation | undefined
        let fade: Animation | undefined
        function measure() {
            motion?.cancel()
            fade?.cancel()
            const distance = label.offsetWidth - box.clientWidth
            box.style.maskImage = distance > 0 ? 'linear-gradient(to right, black calc(100% - 38px), transparent)' : ''
            if (distance <= 0 || reduced.matches || !box.clientWidth) return
            const home = { transform: 'translateX(0)' }
            const end = { transform: 'translateX(-' + distance + 'px)' }
            motion = label.animate([
                home, { ...home, offset: .55, easing: 'ease-in-out' },
                { ...end, offset: .75 }, { ...end, offset: .84, easing: 'ease-in-out' }, home,
            ], { duration: 22000, iterations: Infinity })
            const right = { maskImage: box.style.maskImage }
            const left = { maskImage: 'linear-gradient(to right, transparent, black 38px)' }
            fade = box.animate([right, { ...right, offset: .62 }, { ...left, offset: .73 },
                { ...left, offset: .85 }, { ...right, offset: .95 }, right], { duration: 22000, iterations: Infinity })
            motion.startTime = fade.startTime = 0
        }
        const observer = new ResizeObserver(measure)
        observer.observe(box)
        observer.observe(label)
        reduced.addEventListener('change', measure)
        return () => {
            motion?.cancel()
            fade?.cancel()
            observer.disconnect()
            reduced.removeEventListener('change', measure)
        }
    }, [title])
    return <span ref={viewport} className='block min-w-0 flex-1 overflow-hidden whitespace-nowrap'>
        <span className='block w-max'>{title}</span>
    </span>
}
