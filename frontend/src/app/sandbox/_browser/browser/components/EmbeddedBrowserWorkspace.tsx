'use client'

import type { BrowserWorkspaceProps } from './BrowserWorkspaceTypes'

type Props = Pick<BrowserWorkspaceProps,
    'loadingBrowser' | 'runIsActive' | 'normalizedTarget' | 'runBlocker' | 'streamUrl' |
    'viewportFrame' | 'streamRef' | 'streamHasFrame' | 'streamNeedsGesture' |
    'activeViewportImage' | 'imageRef' | 'viewportRef' | 'keyBrowserFrame' | 'waitingForFrame'
>

export function EmbeddedBrowserWorkspace(props: Props) {
    const { loadingBrowser, runIsActive, normalizedTarget, runBlocker, streamUrl, viewportFrame,
        streamRef, streamHasFrame, streamNeedsGesture, activeViewportImage, viewportRef,
        keyBrowserFrame, waitingForFrame } = props
    return <main className='min-h-0 w-full overflow-hidden bg-ui-canvas text-ui-text'>
        <div className='flex h-8 items-center gap-2 border-b border-ui-border/70 px-3 text-xs text-ui-muted'>
            <span className='h-2 w-2 animate-pulse rounded-full bg-ui-primary' />
            <span className='truncate'>
                {runIsActive ? `Browsing ${hostName(normalizedTarget)}…` : runBlocker || 'Browser session ended.'}
            </span>
        </div>
        <div
            ref={viewportRef}
            className='relative min-h-40 w-full overflow-hidden bg-ui-canvas'
            style={{ aspectRatio: `${viewportFrame.width} / ${viewportFrame.height}` }}
            data-browser-viewport
            role='application'
            aria-label='Live isolated browser page'
            tabIndex={-1}
            onKeyDown={keyBrowserFrame}
        >
            {runIsActive && streamUrl ? <iframe
                ref={streamRef}
                src={streamUrl}
                title='Live browser sandbox'
                className='absolute inset-0 h-full w-full border-0 bg-ui-canvas'
                allow='autoplay; clipboard-read; clipboard-write; fullscreen'
                sandbox='allow-scripts allow-same-origin allow-forms allow-pointer-lock allow-popups allow-downloads'
            /> : activeViewportImage ? <img
                ref={props.imageRef}
                src={activeViewportImage}
                alt='Live browser page'
                className='absolute inset-0 h-full w-full bg-ui-canvas object-contain'
            /> : <div role='status' className='grid h-full min-h-40 place-items-center p-4 text-center text-xs text-ui-muted'>
                {runBlocker || (loadingBrowser || waitingForFrame ? 'Loading page…' : 'Browser page unavailable.')}
            </div>}
            {streamNeedsGesture && !streamHasFrame ? <button
                type='button'
                onClick={() => streamRef.current?.contentWindow?.focus()}
                className='absolute inset-0 grid place-items-center bg-ui-canvas/60 text-xs text-ui-text'
            >Tap to resume browser</button> : null}
        </div>
    </main>
}

function hostName(value: string) {
    try { return new URL(value).hostname } catch { return value }
}
