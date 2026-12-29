import { useShareTerminalViewer } from './useShareTerminalViewer'

type TerminalViewerProps = {
    open: boolean
    share: Share
    chunks: string[]
    status: string
    isDone?: boolean
    sendInput: (message: string) => { status: boolean, message?: string }
    sendResize: (cols: number, rows: number) => void
}

export default function TerminalViewer({ open, share, chunks, sendInput, sendResize }: TerminalViewerProps) {
    const { containerRef, focusTerminal } = useShareTerminalViewer({
        open,
        shareId: share.id,
        chunks,
        sendInput,
        sendResize,
    })

    return (
        <div className='relative h-full min-w-0 w-full overflow-hidden rounded-md bg-ui-canvas'>
            <div
                ref={containerRef}
                onClick={focusTerminal}
                className='h-full min-w-0 w-full overflow-hidden rounded-md bg-ui-canvas'
                data-share-terminal={share.alias}
                data-testid='share-terminal-xterm'
            />
        </div>
    )
}
