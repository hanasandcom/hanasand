'use client'

import { useEffect, useRef, useState } from 'react'

export default function usePreviewControlSize() {
    const previewRef = useRef<HTMLDivElement>(null)
    const [size, setSize] = useState(42)
    useEffect(() => {
        const element = previewRef.current
        if (!element) return
        const update = () => {
            const bounds = element.getBoundingClientRect()
            const next = Math.floor(Math.min((bounds.height - 46) / 6, (bounds.width - 38) / 4.75))
            setSize(Math.max(1, next))
        }
        const observer = new ResizeObserver(update)
        observer.observe(element)
        update()
        return () => observer.disconnect()
    }, [])
    return { previewRef, size }
}
