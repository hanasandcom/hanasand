import Link from 'next/link'
import { AlertTriangle, CheckCircle2, LoaderCircle, Sparkles } from 'lucide-react'


export function EmptyComposerState({ hasReadyModel, isAuthenticated }: { hasReadyModel: boolean, isAuthenticated: boolean }) {
    return (
        <div className='flex h-full min-h-[28rem] items-center justify-center'>
            <div className='max-w-xl text-center'>
                <h2 className='text-2xl font-medium tracking-tight text-ui-text sm:text-3xl'>
                    What can I help with?
                </h2>
                {!hasReadyModel ? (
                    <div className='mt-4 flex flex-wrap justify-center gap-2 text-xs text-ui-muted'>
                        <Link href='/s' className='inline-flex min-h-8 items-center rounded-lg border border-ui-border bg-ui-panel px-3 py-1.5 font-semibold transition-colors hover:bg-ui-raised hover:text-ui-text'>
                            Open context
                        </Link>
                        {!isAuthenticated ? <Link href='/login' className='inline-flex min-h-8 items-center rounded-lg border border-ui-border bg-ui-panel px-3 py-1.5 font-semibold transition-colors hover:bg-ui-raised hover:text-ui-text'>Sign in to save chats and keep history</Link> : null}
                    </div>
                ) : null}
            </div>
        </div>
    )
}

export function ToolMessage({
    message,
    artifacts,
}: {
    message: AIConversationMessage
    artifacts: AIArtifact[]
}) {
    const state = typeof message.metadata?.toolState === 'string' ? message.metadata.toolState : 'running'
    const isBrowserTask = message.metadata?.tool === 'browser_task' || message.content.includes('Tool browser_task executed')
    const browserSummary = isBrowserTask ? getBrowserVerificationSummary(message, artifacts) : null
    if (isBrowserTask) {
        const url = browserSummary?.url || (typeof message.metadata?.browserUrl === 'string' ? message.metadata.browserUrl : null)
        const host = typeof message.metadata?.browserHost === 'string' ? message.metadata.browserHost : getBrowserHost(url)
        const title = browserSummary?.title || (typeof message.metadata?.browserTitle === 'string' ? message.metadata.browserTitle : null)
        const excerpt = typeof message.metadata?.browserExcerpt === 'string' ? message.metadata.browserExcerpt : null
        const activity = typeof message.metadata?.browserActivity === 'string' ? message.metadata.browserActivity : null
        const frame = readBrowserFrame(message.metadata?.browserFrame)
        const details = state === 'running' ? null : message.content
        const statusLabel = state === 'running'
            ? message.content
            : state === 'error'
                ? 'Browser task failed'
                : browserSummary?.status === 'issues' ? 'Browser check found issues' : 'Page checked'
        return <div className='max-w-xl'>
            <div className='overflow-hidden rounded-2xl border border-ui-border bg-ui-panel shadow-sm'>
                {frame ? <img
                    src={`data:image/jpeg;base64,${frame.image}`}
                    alt={title ? `Live browser preview of ${title}` : 'Live browser page preview'}
                    className='block aspect-video w-full bg-ui-raised object-contain'
                    width={frame.width}
                    height={frame.height}
                /> : null}
                <div className='flex items-center gap-3 p-3'>
                    {!frame ? <div className='grid h-12 w-16 shrink-0 place-items-center rounded-xl bg-ui-raised text-ui-muted'>
                        <span className='text-[10px] font-semibold uppercase tracking-wide'>Web</span>
                    </div> : null}
                    <div className='min-w-0 flex-1'>
                        {url ? <a href={url} target='_blank' rel='noopener noreferrer' className='block truncate text-sm font-semibold text-ui-text hover:underline'>{title || host || url}</a> : <div className='truncate text-sm font-semibold text-ui-text'>{title || 'Browser task'}</div>}
                        <div className='mt-0.5 truncate text-xs text-ui-muted'>{host || url || 'Browser'}</div>
                    </div>
                    {state === 'running'
                        ? <span className='shrink-0 text-ui-primary'><Sparkles className='h-4 w-4 animate-pulse' aria-hidden='true' /></span>
                        : state === 'error' || browserSummary?.status === 'issues'
                            ? <AlertTriangle
                                className='h-4 w-4 shrink-0 text-ui-warning'
                                aria-label='Browser task found issues'
                            />
                            : <CheckCircle2 className='h-4 w-4 shrink-0 text-ui-success' aria-label='Browser task complete' />}
                </div>
                <div
                    role='status'
                    aria-live='polite'
                    className='flex items-center gap-2 border-t border-ui-border/70 px-3 py-2 text-xs text-ui-muted'
                >
                    {state === 'running' ? <Sparkles className='h-3.5 w-3.5 animate-pulse text-ui-primary' aria-hidden='true' /> : null}
                    <span className='min-w-0 flex-1'>
                        <span className='block'>{statusLabel}</span>
                        {state === 'running' && activity ? (
                            <span className='mt-0.5 block truncate text-[11px] text-ui-muted/80'>
                                {activity}
                            </span>
                        ) : null}
                    </span>
                    {frame || browserSummary?.hasScreenshot ? <span className='ml-auto'>Screenshot captured</span> : null}
                </div>
                {excerpt ? <p className='line-clamp-2 border-t border-ui-border/70 px-3 py-2 text-xs leading-5 text-ui-muted'>{excerpt}</p> : null}
            </div>
            {details ? <details className='mt-1 text-xs text-ui-muted'>
                <summary className='w-fit cursor-pointer list-none rounded px-1 py-0.5 hover:bg-ui-raised hover:text-ui-text [&::-webkit-details-marker]:hidden'>Details</summary>
                <div className='mt-1 max-h-64 overflow-auto whitespace-pre-wrap wrap-break-word rounded-lg border border-ui-border bg-ui-panel p-3 leading-5'>{details}</div>
            </details> : null}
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
                <div className='mt-1 whitespace-pre-wrap wrap-break-word border-l border-ui-border pl-3 leading-5'>{detail}</div>
            </details> : null}
        </div>
    )
}

function readBrowserFrame(value: unknown): { image: string; width: number; height: number } | null {
    if (!value || typeof value !== 'object') return null
    const frame = value as Record<string, unknown>
    if (frame.encoding !== 'jpeg' || typeof frame.image !== 'string' || frame.image.length > 1_500_000) return null
    if (typeof frame.width !== 'number' || typeof frame.height !== 'number') return null
    return { image: frame.image, width: frame.width, height: frame.height }
}

function getBrowserHost(url: string | null) {
    if (!url) return null
    try { return new URL(url).hostname } catch { return url }
}

function getBrowserVerificationSummary(message: AIConversationMessage, artifacts: AIArtifact[]) {
    if (!message.content.includes('Tool browser_task executed')) {
        return null
    }

    const lines = message.content.split('\n')
    const url = lines.find((line) => line.startsWith('Tool browser_task executed for URL: '))?.replace('Tool browser_task executed for URL: ', '') || null
    const title = lines.find((line) => line.startsWith('Title: '))?.replace('Title: ', '') || null
    const pageErrors = extractBrowserSection(message.content, 'Page errors:')
    const consoleMessages = extractBrowserSection(message.content, 'Console:')
    const hasScreenshot = artifacts.some((artifact) => artifact.kind === 'screenshot')

    return {
        status: (pageErrors.length || consoleMessages.length || message.error ? 'issues' : 'passed') as 'issues' | 'passed',
        url,
        title,
        pageErrors,
        consoleMessages,
        hasScreenshot,
    }
}

function extractBrowserSection(content: string, label: string) {
    const normalized = content.replace(/\r\n/g, '\n')
    const marker = `${label}\n`
    const startIndex = normalized.indexOf(marker)

    if (startIndex === -1) {
        return []
    }

    const sectionStart = startIndex + marker.length
    const remaining = normalized.slice(sectionStart)
    const sectionEnd = remaining.indexOf('\n\n')
    const rawSection = (sectionEnd === -1 ? remaining : remaining.slice(0, sectionEnd)).trim()

    if (!rawSection || rawSection === '<none>') {
        return []
    }

    return rawSection.split('\n').map((line) => line.trim()).filter(Boolean)
}
