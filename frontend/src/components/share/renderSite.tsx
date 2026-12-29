import { previewEndpoint } from '@/utils/toolHandoffs'
import { removeCookie, setCookie } from 'hanasand/cookies'
import type { ShareRuntimeCapability } from '@/utils/share/runtimeCapabilities'
import { X } from 'lucide-react'
import { Dispatch, SetStateAction, useEffect, useState } from 'react'

type ShowSiteProps = {
    share: Share | null
    renderSite: boolean
    sharePageWidth: number
    setRenderSite: Dispatch<SetStateAction<boolean>>
    triggerChange: boolean | 'close'
    setTriggerChange: Dispatch<SetStateAction<boolean | 'close'>>
    capability: ShareRuntimeCapability
}

export default function RenderSite({
    share,
    renderSite,
    setRenderSite,
    sharePageWidth,
    triggerChange,
    setTriggerChange,
    capability
}: ShowSiteProps) {
    const [width, setWidth] = useState(sharePageWidth)

    function handleMouseDown(e: React.MouseEvent) {
        e.preventDefault()
        const startX = e.clientX
        const startWidth = width

        function onMouseMove(e: MouseEvent) {
            const delta = e.clientX - startX
            const newWidth = Math.min(Math.max(startWidth - delta, 0), window.innerWidth * 0.9)
            setWidth(newWidth)
        }

        function cleanup() {
            document.removeEventListener('mousemove', onMouseMove)
            document.removeEventListener('mouseup', cleanup)
            document.removeEventListener('mouseleave', cleanup)
            document.removeEventListener('visibilitychange', handleVisibilityChange)
            document.body.style.userSelect = ''
            document.body.style.cursor = ''

            setWidth(prev => {
                if (prev < 20) {
                    setRenderSite(false)
                    return 0
                }
                return prev
            })
        }

        function handleVisibilityChange() {
            if (document.hidden) {
                cleanup()
            }
        }

        document.addEventListener('mousemove', onMouseMove)
        document.addEventListener('mouseup', cleanup)
        document.addEventListener('mouseleave', cleanup)
        document.addEventListener('visibilitychange', handleVisibilityChange)
        document.body.style.userSelect = 'none'
        document.body.style.cursor = 'col-resize'
    }

    function fade(prev: boolean) {
        const start = width
        const target = prev ? 0 : 500
        const duration = 1000
        const minSpeed = 150

        const distance = Math.abs(target - start)
        const minDuration = (distance / minSpeed) * 1000
        const finalDuration = Math.min(duration, minDuration)

        const startTime = performance.now()

        function animate(now: number) {
            const elapsed = now - startTime
            const t = Math.min(elapsed / finalDuration, 1)
            const newWidth = start + (target - start) * t
            setWidth(newWidth)

            if (t < 1) requestAnimationFrame(animate)
        }

        requestAnimationFrame(animate)
    }

    function handleChange() {
        setRenderSite(prev => { fade(prev); return !prev })
    }

    useEffect(() => {
        if (width >= 20 && !renderSite) {
            setRenderSite(true)
        } else if (width < 20 && renderSite) {
            setRenderSite(false)
        }

        return () => {
            if (renderSite) {
                setCookie('sharePageWidth', String(width))
            } else {
                removeCookie('sharePageWidth')
            }
        }
    }, [width, renderSite, setRenderSite])

    useEffect(() => {
        if (!capability.hasHttpSurface) {
            if (renderSite) {
                setRenderSite(false)
            }
            if (triggerChange) {
                setTriggerChange(false)
            }
            return
        }

        if (triggerChange === 'close') {
            fade(true)
            setRenderSite(false)
            setTriggerChange(false)
            return
        }

        if (triggerChange) {
            handleChange()
            setTriggerChange(false)
        }
    }, [capability.hasHttpSurface, renderSite, setRenderSite, triggerChange, setTriggerChange])

    if (!capability.hasHttpSurface || (!renderSite && width === 0)) {
        return null
    }

    return (
        <div style={{ width }} className={`${renderSite ? 'relative min-w-0 shrink-0 max-md:fixed max-md:inset-0 max-md:z-[150] max-md:w-full! max-md:bg-ui-canvas' : 'absolute right-0 bottom-0 z-100 w-2 h-full'} pb-25`}>
            <div
                onMouseDown={handleMouseDown}
                className='max-md:hidden absolute top-0 right-0 h-full w-2 cursor-col-resize z-20 pl-2 pr-8 group grid place-items-center'
                style={{ right: width - (renderSite ? 22 : 18) }}
            >
                <div style={{ left: renderSite ? 14 : 18 }} className='l-100 absolute right-5 h-full w-2 group-hover:bg-ui-raised' />
                <div className='absolute right-5 h-10 w-1 rounded-full bg-ui-border group-hover:bg-ui-primary/30' />
            </div>

            {renderSite && width > 0 && !capability.canPreview && (
                <h1 className='mt-13 grid h-full w-full place-items-center border-none px-6 text-center text-sm text-ui-muted'>{capability.reason}</h1>
            )}

            {renderSite && width > 0 && capability.canPreview && share?.alias && (
                <iframe
                    src={`https://${share.alias}.hanasand.com`}
                    className='absolute w-full h-full min-w-0 border-none rounded-lg'
                    title='Embedded Site'
                ></iframe>
            )}

            {renderSite && width > 0 && capability.canPreview && share?.alias && previewEndpoint(share.alias) && (
                <a href={`/test?preview=${encodeURIComponent(share.alias)}`} target='_blank' rel='noopener noreferrer'
                    className='absolute top-2 right-12 inline-flex h-8 items-center rounded-lg border border-ui-border bg-ui-panel px-2 text-xs font-semibold text-ui-text hover:underline'>
                    Check endpoint
                </a>
            )}
            {renderSite && (
                <button type='button' aria-label='Hide site' title='Hide site' onClick={handleChange}
                    className='absolute top-2 right-2 grid size-8 place-items-center rounded-lg border border-ui-border bg-ui-panel text-ui-text'>
                    <X className='size-4' />
                </button>
            )}
        </div>
    )
}
