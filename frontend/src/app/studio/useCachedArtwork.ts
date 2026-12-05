'use client'

import { useEffect, useRef, useState } from 'react'

export default function useCachedArtwork(entry: object | undefined, enabled: boolean, currentUrl: string | undefined, artworkForLevel: (level: number) => string | undefined) {
    const [cachedArtwork, setCachedArtwork] = useState<Record<string, string>>({})
    const selection = useRef({ currentUrl, artworkForLevel })
    selection.current = { currentUrl, artworkForLevel }
    useEffect(() => {
        if (!entry || !enabled) return
        const controller = new AbortController()
        const objectUrls: string[] = []
        const { currentUrl, artworkForLevel } = selection.current
        const urls = [...new Set([currentUrl, ...Array.from({ length: 11 }, (_, index) => artworkForLevel(index))].filter((url): url is string => !!url))]
        let index = 0
        setCachedArtwork({})
        const worker = async () => {
            while (!controller.signal.aborted && index < urls.length) {
                const url = urls[index++]
                try {
                    const response = await fetch(url, { signal: controller.signal })
                    if (!response.ok) throw new Error('Artwork unavailable')
                    const blob = await response.blob()
                    if (controller.signal.aborted) return
                    const objectUrl = URL.createObjectURL(blob)
                    objectUrls.push(objectUrl)
                    setCachedArtwork(current => ({ ...current, [url]: objectUrl }))
                } catch {
                    if (!controller.signal.aborted) setCachedArtwork(current => ({ ...current, [url]: url }))
                }
            }
        }
        for (let workerIndex = 0; workerIndex < 3; workerIndex++) void worker()
        return () => { controller.abort(); objectUrls.forEach(url => URL.revokeObjectURL(url)) }
    }, [entry, enabled])
    return cachedArtwork
}
