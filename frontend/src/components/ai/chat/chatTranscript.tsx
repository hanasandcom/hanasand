import NextPreview from './NextPreview'
import { SandboxActions } from './SandboxActions'
import { ReplyActions } from './ReplyActions'
import { ProjectActivity } from './ProjectActivity'
import { streamingTool } from './streamingTool'
import { AgentActivity, agentTranscript } from './agentActivity'
import { repeatsCardTitle } from './visualization'
import { VisualizationCard } from './visualizationCard'
import { BrowserPages } from './browserPages'
import { HostPowerPreview } from './hostPowerPreview'
import { useState, type RefObject } from 'react'
import { ArrowDown, ArrowUp, Pencil, Sparkles, Trash2 } from 'lucide-react'
import { ArtifactList } from './chatArtifacts'
import { EmptyComposerState, ToolMessage } from './chatMessages'
import { MarkdownBlock } from './chatMarkdown'
import { ThinkingIndicator } from './ThinkingIndicator'
import { activityRows, ChatActivityResults } from './chatActivityResults'
import { ChatMessageAttachments } from './chatMessageAttachments'
import { MailArtifacts } from './mailArtifacts'
import { NavigationArtifacts } from './navigationArtifacts'
import type { AttachmentReference } from './attachmentCitation'
import { InferenceTimingDetails } from './InferenceTimingDetails'
import type { InferenceTiming } from '../workbench/inferenceTiming'
import type { ProjectStartupTiming } from '@/components/vms/consoleStartupTiming'

export function ChatTranscript({
    openStudio, setup, browser, agentSend, stopAgent, onRetry, conversation, scrollRef, isThinking, suggestions, onSelectSuggestion,
    onEditPrompt, onDeletePrompt, onMovePrompt, onPreview, onProjectStartupTiming,
}: {
    openStudio?: (id: string) => void
    onRetry?: (prompt: string) => void
    stopAgent?: () => void
    agentSend?: import('./agentFollowup').AgentSend
    browser?: import('../workbench/liveBrowser').LiveBrowser
    conversation: AIConversation | null
    setup?: boolean
    scrollRef: RefObject<HTMLDivElement | null>
    isThinking: boolean
    suggestions: string[]
    onSelectSuggestion: (suggestion: string) => void
    onEditPrompt: (id: string) => void
    onDeletePrompt: (id: string) => void
    onMovePrompt: (id: string, direction: 'up' | 'down') => void
    onPreview: (artifact: AIArtifact | null) => void
    onProjectStartupTiming?: (messageId: string, timing: ProjectStartupTiming) => void
}) {
    const [attachmentReference, setAttachmentReference] = useState<AttachmentReference>()
    const hasPendingAssistant = Boolean(conversation?.messages.some(message => message.role === 'assistant' && message.pending))
    return <div ref={scrollRef} className={setup ? 'min-w-0 max-w-full py-3'
        : 'min-h-0 w-full max-w-full overflow-y-auto px-4 py-8 md:px-8 xl:px-16'}>
        <div className='mx-auto w-full max-w-4xl space-y-6'>
            {!conversation?.messages.length ? (
                <EmptyComposerState suggestions={suggestions} onSelectSuggestion={onSelectSuggestion} />
            ) : conversation.messages
                .filter(message => !message.metadata?.agentThread)
                .filter(message => !(message.role === 'tool' && message.metadata?.memoryAction === true)
                    && !(message.role === 'tool' && message.metadata?.tool !== 'browser_task'
                        && message.metadata?.tool !== 'create_project'))
                .map((original, index, visible) => {
                    if (original.role === 'tool' && original.metadata?.tool === 'create_project'
                        && visible[index - 1]?.role === 'assistant') return null
                    const next = visible[index + 1]
                    const project = original.role === 'assistant' && next?.role === 'tool' && next.metadata?.tool === 'create_project' ? next : undefined
                    const stream = original.pending && original.role === 'assistant'
                        ? streamingTool(original.content) : undefined
                    const { content, agents } = agentTranscript(original.error && busyError.test(original.content) ? 'Server busy' : stream?.text ?? original.content, original.metadata?.toolActivities)
                    const message = content === original.content ? original : { ...original, content }
                    const rows = activityRows(message.metadata?.toolActivities, message.pending)
                    const timer = !message.pending && <InferenceTimingDetails project={project}
                        timing={message.metadata?.inferenceTiming as InferenceTiming | undefined}/>
                    const artifacts = Array.isArray(message.metadata?.artifacts) ? message.metadata.artifacts as AIArtifact[] : []
                    const titleOnly = message.role === 'assistant' && !message.pending && !message.error
                        && repeatsCardTitle(message.content, artifacts)
                    const nonMailArtifacts = artifacts.filter(artifact => (
                        artifact.kind !== 'mail_search_results' && artifact.kind !== 'mail_message'
                    ))
                    const standardArtifacts = nonMailArtifacts.filter(artifact => (
                        ['screenshot', 'link', 'file', 'diff'].includes(artifact.kind)
                    ))
                    const author = conversation.isGroup && message.role === 'user' ? message.authorUsername || (message.authorId ? 'You' : 'Unknown author') : null
                    const articleLabel = message.role === 'user' ? author || 'You' : message.role === 'tool' ? 'Activity' : 'Assistant'
                    const isBrowserTask = message.role === 'tool'
                        && (message.metadata?.tool === 'browser_task' || message.content.includes('Tool browser_task executed'))
                    const articleClass = message.role === 'user'
                        ? 'ml-auto text-left text-ui-text'
                        : message.role === 'tool'
                            ? 'rounded-xl border border-ui-border bg-ui-raised px-4 py-3.5 text-ui-muted'
                            : 'text-ui-text'
                    return <article key={message.id} aria-label={articleLabel} className={`group/reply max-w-3xl ${articleClass}`}>
                        {message.role === 'user' ? <>
                            {author && <div className='mb-1.5 text-right text-xs font-medium text-ui-muted'>{author}</div>}
                            <ChatMessageAttachments files={message.metadata?.files} reference={attachmentReference} />
                            {message.content ? <div className='ml-auto w-fit max-w-full rounded-3xl bg-ui-raised px-4 py-3'>
                                <MarkdownBlock content={message.content} />
                            </div> : null}
                            {!(Array.isArray(message.metadata?.files) && message.metadata.files.length) && <SandboxActions prompt={message.content}/>}
                            {typeof message.metadata?.promptPortalId === 'string' && message.metadata.promptPortalStatus === 'queued' ? <PromptActions id={message.metadata.promptPortalId} onEdit={onEditPrompt} onDelete={onDeletePrompt} onMove={onMovePrompt} /> : null}
                        </> : message.role === 'tool' && message.metadata?.tool === 'create_project'
                            ? <ProjectActivity message={message} onStartupTiming={onProjectStartupTiming} />
                            : message.role === 'tool' ? <ToolMessage message={message} /> : <>
                                <div className='flex flex-wrap items-end gap-x-2 [&>div]:min-w-[min(10rem,100%)] [&>div]:flex-1'>
                                    {message.content && !titleOnly ? <MarkdownBlock content={message.content} assistant pages={browser?.pages} sources={Array.isArray(message.metadata?.toolActivities) ? message.metadata.toolActivities.flatMap(item=>Array.isArray(item?.webActivity?.results) ? item.webActivity.results : []) : []}
                                        onAttachmentReference={setAttachmentReference}/> : null}
                                    {!rows.labels.length && timer}
                                </div>
                                {message.role === 'assistant' && !message.pending && !message.error &&
                                    <NextPreview openStudio={openStudio} source={message.content} id={message.id} />}
                                {browser && <BrowserPages pending={!!message.pending} browser={browser} conversationId={conversation.id} messageId={message.id} />}
                                <ChatActivityResults rows={rows} timer={timer} activities={message.metadata?.toolActivities} pending={message.pending}
                                    onSelectSuggestion={onSelectSuggestion}>
                                    {message.pending && !browser?.pages.some(p => p.assistantMessageId === message.id && p.activity) ? <div className={message.content ? 'mt-3' : undefined}>
                                        <ThinkingIndicator
                                            createdAt={message.createdAt}
                                            working={Boolean(message.content)}
                                            activity={stream?.activity}
                                            label={typeof message.metadata?.toolProgressLabel === 'string'
                                                ? message.metadata.toolProgressLabel : undefined}
                                        />
                                    </div> : null}
                                </ChatActivityResults>
                                <AgentActivity agents={agents} pending={message.pending} parent={message.id} stop={stopAgent}
                                    messages={conversation.messages} send={agentSend} busy={hasPendingAssistant || isThinking} />
                                <MemoryNotice changes={message.metadata?.memoryChanges} />
                            </>}
                        {isBrowserTask
                            ? null : <>
                                <MailArtifacts artifacts={artifacts} />
                                {message.role === 'assistant' && !message.pending && !message.error && artifacts.map((item, i) =>
                                    item.kind === 'visualization' ? <VisualizationCard key={i} artifact={item} />
                                        : item.kind === 'host_power_preview' ? <HostPowerPreview key={i} data={item.data} /> : null)}
                                <NavigationArtifacts artifacts={artifacts} />
                                <ArtifactList artifacts={standardArtifacts} onPreview={onPreview} />
                            </>}
                        {project && <div className='mt-3 rounded-xl border border-ui-border bg-ui-raised px-4 py-3.5 text-ui-muted'>
                            <ProjectActivity key={project.id} message={project} onStartupTiming={onProjectStartupTiming} />
                        </div>}
                        {message.role === 'assistant' && !message.pending && <ReplyActions chat={conversation} message={message}
                            retry={hasPendingAssistant ? undefined : onRetry} />}
                    </article>
                })}
            {isThinking && !hasPendingAssistant ? <article aria-label='Assistant' className='max-w-3xl text-ui-text'><div className='text-sm text-ui-muted'><ThinkingIndicator /></div></article> : null}
        </div>
    </div>
}

function MemoryNotice({ changes }: { changes: unknown }) {
    if (!Array.isArray(changes)) return null
    const validChanges = changes.filter((change): change is { action: 'remember' | 'forget', label: string } => (
        Boolean(change) && typeof change === 'object'
        && ['remember', 'forget'].includes(String((change as { action?: unknown }).action))
        && typeof (change as { label?: unknown }).label === 'string'
    ))
    if (!validChanges.length) return null
    const line = (change: { action: 'remember' | 'forget', label: string }) => (
        `Hanasand AI will ${change.action === 'remember' ? 'remember' : 'forget'} ${change.label}`
    )
    return <div className='mt-3 flex items-start gap-2 text-xs text-ui-muted'>
        <Sparkles aria-hidden='true' className='mt-0.5 h-3.5 w-3.5 shrink-0' />
        {validChanges.length < 3
            ? <div className='space-y-1'>
                {validChanges.map((change, index) => <div key={`${change.action}-${change.label}-${index}`}>{line(change)}</div>)}
            </div>
            : <details className='group'>
                <summary className='cursor-pointer list-none [&::-webkit-details-marker]:hidden'>
                    Hanasand AI will update your preferences
                </summary>
                <div className='mt-2 space-y-1 pl-1'>
                    {validChanges.map((change, index) => <div key={`${change.action}-${change.label}-${index}`}>{line(change)}</div>)}
                </div>
            </details>}
    </div>
}

function PromptActions({ id, onEdit, onDelete, onMove }: { id: string, onEdit: (id: string) => void, onDelete: (id: string) => void, onMove: (id: string, direction: 'up' | 'down') => void }) {
    return <div className='mt-2 flex justify-end gap-1'>
        <button type='button' aria-label='Move instruction up' title='Move up' onClick={() => onMove(id, 'up')} className={actionButton}><ArrowUp className='h-3.5 w-3.5' /></button>
        <button type='button' aria-label='Move instruction down' title='Move down' onClick={() => onMove(id, 'down')} className={actionButton}><ArrowDown className='h-3.5 w-3.5' /></button>
        <button type='button' aria-label='Edit instruction' title='Edit' onClick={() => onEdit(id)} className={actionButton}><Pencil className='h-3.5 w-3.5' /></button>
        <button type='button' aria-label='Delete instruction' title='Delete' onClick={() => onDelete(id)} className={actionButton}><Trash2 className='h-3.5 w-3.5' /></button>
    </div>
}

const actionButton = 'grid h-7 w-7 place-items-center rounded-full text-ui-muted hover:bg-ui-canvas hover:text-ui-text'

const busyError = /^(?:The model queue is full\.|All operation slots are busy\.|Model request failed with status (?:429|503)\b|Server busy\b)/i
