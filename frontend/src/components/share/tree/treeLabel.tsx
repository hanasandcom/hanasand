import { useLayoutEffect, useRef, useState } from 'react'

export function TreeLabel({ name }: { name: string }) {
    const label = useRef<HTMLSpanElement>(null)
    const [overflow, setOverflow] = useState(false)
    useLayoutEffect(() => {
        const element = label.current
        if (!element) return
        const measure = () => setOverflow(element.scrollWidth > element.clientWidth)
        measure()
        const observer = new ResizeObserver(measure)
        observer.observe(element)
        if (element.firstElementChild) observer.observe(element.firstElementChild)
        return () => observer.disconnect()
    }, [name])

    return (
        <span ref={label} title={name} className='min-w-0 flex-1 overflow-hidden whitespace-nowrap'
            style={{ maskImage: overflow ? 'linear-gradient(to right, black calc(100% - 1.25rem), transparent)' : undefined }}>
            <span className='inline-block'>{name}</span>
        </span>
    )
}
