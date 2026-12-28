import { AlertTriangle, CheckCircle2, LoaderCircle } from 'lucide-react'

export function EmptyComposerState({ suggestions = [], onSelectSuggestion }: {
    suggestions?: string[]
    onSelectSuggestion?: (suggestion: string) => void
}) {
    return (
        <div className='flex h-full min-h-[28rem] items-center justify-center'>
            <div className='max-w-xl text-center'>
                <h2 className='text-2xl font-medium tracking-tight text-ui-text sm:text-3xl'>
                    What can I help with?
                </h2>
                {suggestions.length ? <div className='mt-5 flex flex-wrap justify-center gap-2'>
                    {suggestions.map((suggestion) => (
                        <button
                            key={suggestion}
                            type='button'
                            onClick={() => onSelectSuggestion?.(suggestion)}
                            className={[
                                'rounded-full border border-ui-border px-3 py-1.5 text-sm text-ui-muted',
                                'transition hover:bg-ui-raised hover:text-ui-text',
                            ].join(' ')}
                        >{suggestion}</button>
                    ))}
                </div> : null}
            </div>
        </div>
    )
}

export function ToolMessage({
    message,
}: {
    message: AIConversationMessage
}) {
    const state = typeof message.metadata?.toolState === 'string' ? message.metadata.toolState : 'running'
    const isBrowserTask = message.metadata?.tool === 'browser_task' || message.content.includes('Tool browser_task executed')
    const browserSummary = isBrowserTask ? getBrowserVerificationSummary(message) : null
    if (isBrowserTask) {
        const url = browserSummary?.url || (typeof message.metadata?.browserUrl === 'string' ? message.metadata.browserUrl : null)
        const title = browserSummary?.title || (typeof message.metadata?.browserTitle === 'string' ? message.metadata.browserTitle : null)
        const frame = readBrowserFrame(message.metadata?.browserFrame)
        let host = ''
        try { host = url ? new URL(url).hostname : '' } catch { /* Old messages may omit the site. */ }
        const activity = message.metadata?.browserActivity
        const firstInteractive = duration(message.metadata?.browserFirstInteractiveMs)
        const taskDuration = duration(message.metadata?.toolDurationMs)
        const batchDuration = duration(message.metadata?.browserBatchDurationMs)
        return <div className='max-w-xl' aria-label={frame && host ? 'Browsing ' + host : undefined}
            title={frame && typeof activity === 'string' ? activity.slice(0, 160) : undefined}>
            <div className='overflow-hidden rounded-2xl border border-ui-border bg-ui-panel shadow-sm'>
                {frame ? <img
                    src={`data:image/jpeg;base64,${frame.image}`}
                    alt={title ? `Live browser preview of ${title}` : 'Live browser page preview'}
                    className='block aspect-video w-full bg-ui-raised object-contain'
                    width={frame.width}
                    height={frame.height}
                /> : null}
                <div className='min-w-0 p-3'>
                    <div className='truncate text-sm font-semibold text-ui-text'>{title || 'Browser task'}</div>
                    {url ? <a href={url} target='_blank' rel='noopener noreferrer' className='mt-0.5 block truncate text-xs text-ui-muted hover:underline'>{url}</a> : null}
                    {firstInteractive || batchDuration ? <div className='mt-1 text-[11px] tabular-nums text-ui-muted'>
                        {firstInteractive ? `Interactive ${firstInteractive}` : null}
                        {firstInteractive && taskDuration ? ' · ' : null}
                        {taskDuration ? `Page ${taskDuration}` : null}
                        {(firstInteractive || taskDuration) && batchDuration ? ' · ' : null}
                        {batchDuration ? `Batch ${batchDuration}` : null}
                    </div> : null}
                </div>
            </div>
        </div>
    }
    const [label, ...detailParts] = message.content.split('\n\n')
    const detail = detailParts.join('\n\n').trim()

    return (
        <div className='space-y-2'>
            <div className='flex min-w-0 items-center gap-2 text-sm text-ui-muted'>
                {state === 'running'
                    ? <LoaderCircle aria-label='In progress' className='h-4 w-4 shrink-0 animate-spin text-ui-primary' />
                    : state === 'error'
                        ? <AlertTriangle aria-label='Failed' className='h-4 w-4 shrink-0 text-ui-warning' />
                        : <CheckCircle2 aria-label='Done' className='h-4 w-4 shrink-0 text-ui-success' />}
                <span className='min-w-0 truncate'>{label}</span>
            </div>
            {detail ? <details className='group ml-6 text-xs text-ui-muted'>
                <summary className='w-fit cursor-pointer list-none rounded px-1 py-0.5 hover:bg-ui-raised hover:text-ui-text [&::-webkit-details-marker]:hidden'>Details</summary>
                <div className='mt-2 max-h-72 overflow-auto whitespace-pre-wrap wrap-anywhere rounded-xl border border-ui-border bg-ui-raised p-3 font-mono leading-5'>{detail}</div>
            </details> : null}
        </div>
    )
}

function duration(value: unknown) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null
    return value < 1000 ? `${Math.round(value)}ms` : `${(value / 1000).toFixed(1)}s`
}

function readBrowserFrame(value: unknown): { image: string; width: number; height: number } | null {
    if (!value || typeof value !== 'object') return null
    const frame = value as Record<string, unknown>
    if (frame.encoding !== 'jpeg' || typeof frame.image !== 'string' || frame.image.length > 1_500_000) return null
    if (typeof frame.width !== 'number' || typeof frame.height !== 'number') return null
    return { image: frame.image, width: frame.width, height: frame.height }
}

function getBrowserVerificationSummary(message: AIConversationMessage) {
    if (!message.content.includes('Tool browser_task executed')) {
        return null
    }

    const lines = message.content.split('\n')
    const url = lines.find((line) => line.startsWith('Tool browser_task executed for URL: '))?.replace('Tool browser_task executed for URL: ', '') || null
    const title = lines.find((line) => line.startsWith('Title: '))?.replace('Title: ', '') || null
    return {
        url,
        title,
    }
}
