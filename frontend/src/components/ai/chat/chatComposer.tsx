import { useCommandSearch } from '@/components/header/siteSearch/CommandSearch'
import { Pause, ArrowUp, ChevronDown, LoaderCircle, X } from 'lucide-react'
import ChatComposerAttachments from './chatComposerAttachments'
import { ComposerStatus } from './ComposerStatus'
import { useEffect, useRef } from 'react'
import Link from 'next/link'
import type { ReactNode } from 'react'
import type { QueuedPromptDisplay } from '../workbench/promptQueue'
import { QueuedPromptList } from './QueuedPromptList'
import { useAttachmentDrop } from './useAttachmentDrop'

export function ChatComposer({
    value,
    blockedReason,
    modelAvailable,
    modelAvailability,
    awaitingResponse, onStop,
    readOnly,
    provider,
    canUseChatGPT,
    isAuthenticated,
    promptFiles,
    attachmentProgress,
    onCancelUpload,
    queuedPrompts,
    promptBusy,
    promptError,
    onProviderChange,
    onPromptFilesChange,
    requestControls,
    onChange,
    onSend,
    onMoveQueuedPrompt,
    onEditQueuedPrompt,
    onDeleteQueuedPrompt,
    onSendQueuedPromptNext,
}: {
    value: string;
    blockedReason: string | null;
    modelAvailable: boolean;
    modelAvailability?: AIModelAvailability | null;
    awaitingResponse: boolean;
    onStop?: () => void;
    readOnly: boolean;
    provider: 'hanasand' | 'chatgpt';
    canUseChatGPT: boolean;
    isAuthenticated: boolean;
    promptFiles: FileList | null;
    attachmentProgress?: { loadedBytes: number, totalBytes: number } | null;
    onCancelUpload?: () => void;
    queuedPrompts: QueuedPromptDisplay[];
    promptBusy: boolean;
    promptError: string;
    onProviderChange: (value: 'hanasand' | 'chatgpt') => void;
    onPromptFilesChange: (files: FileList | null) => void;
    requestControls?: ReactNode;
    onChange: (value: string) => void;
    onSend: () => void;
    onMoveQueuedPrompt: (id: string, direction: 'up' | 'down') => void;
    onEditQueuedPrompt: (id: string, prompt: string) => void;
    onDeleteQueuedPrompt: (id: string) => void;
    onSendQueuedPromptNext: (id: string) => void;
}) {
    const textareaRef = useRef<HTMLTextAreaElement>(null)
    const drop = useAttachmentDrop(promptFiles, onPromptFilesChange)
    const queueOnly = !modelAvailable && !readOnly && !blockedReason
    const blocked = readOnly || Boolean(blockedReason)
    const showModelStarting = modelAvailability?.state === 'starting' || modelAvailability?.state === 'unavailable'
    const busy = promptBusy || Boolean(attachmentProgress)
    const search = useCommandSearch(value, Boolean(promptFiles?.length), onSend, blocked || busy, () => onChange(''))
    useEffect(() => {
        const textarea = textareaRef.current
        if (!textarea) return
        if (textarea.closest('[aria-label="Hanasand AI command composer"]')) textarea.focus()
        textarea.style.height = 'auto'
        textarea.style.height = `${Math.min(textarea.scrollHeight, 192)}px`
    }, [value])

    return (
        <div {...drop.handlers} className='relative z-10 bg-ui-canvas px-3 pb-4 pt-3 md:px-8 md:pb-6'>
            <div className='mx-auto max-w-4xl'>
                {search.list}
                {!isAuthenticated && <p className='mb-2 text-center text-xs text-ui-muted'>
                    <Link href='/login' className='font-medium text-ui-muted underline underline-offset-2 hover:text-ui-text'>Sign in</Link>
                    {' '}to save chats and keep your history on other devices.
                </p>}
                {promptError && <p role='alert'
                    className='mb-2 rounded-xl border border-ui-danger/30 bg-ui-panel px-4 py-2 text-sm text-ui-text'>
                    {promptError}
                </p>}
                <ComposerStatus blockedReason={queueOnly ? 'Reconnecting… Messages will queue.' : blockedReason} availability={modelAvailability} />
                <QueuedPromptList
                    queuedPrompts={queuedPrompts}
                    onMove={onMoveQueuedPrompt}
                    onEdit={onEditQueuedPrompt}
                    onDelete={onDeleteQueuedPrompt}
                    onSendNext={onSendQueuedPromptNext}
                />
                <div
                    className={[
                        'relative rounded-3xl border border-ui-border bg-ui-panel shadow-lg shadow-black/10 transition',
                        drop.dragging ? 'ring-2 ring-ui-primary/50' : '',
                        'focus-within:border-ui-border focus-within:ring-2 focus-within:ring-ui-border/40',
                    ].join(' ')}
                >
                    {drop.dragging && <div className={[
                        'pointer-events-none absolute inset-0 z-20 grid place-items-center rounded-3xl',
                        'bg-ui-canvas/90 text-sm font-medium text-ui-text',
                    ].join(' ')}>
                        Drop files to attach
                    </div>}
                    <div className='flex items-end gap-2 px-3 pt-2'>
                        <textarea
                            ref={textareaRef}
                            data-ui-focus-managed-by='container'
                            value={value}
                            onChange={(event) => { search.reset(); onChange(event.target.value) }}
                            onKeyDown={(event) => {
                                if (search.handleKey(event)) return
                                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                                    event.preventDefault()
                                    search.submit()
                                }
                            }}
                            placeholder={search.enabled ? 'Search pages or ask AI…' : 'Message…'}
                            readOnly={readOnly}
                            rows={1}
                            aria-label='Message'
                            className={[
                                'block max-h-48 min-h-10 min-w-0 flex-1 resize-none overflow-y-auto rounded-t-3xl border-0',
                                'bg-transparent px-2 py-2 text-[15px] leading-6 text-ui-text',
                                'outline-none shadow-none placeholder:text-ui-muted',
                                'focus:border-0 focus:outline-none focus:ring-0',
                            ].join(' ')}
                        />
                        {awaitingResponse && onStop ? <button type='button' aria-label='Stop response' title='Stop response'
                            onClick={onStop}
                            className='mb-1 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ui-text text-ui-canvas'>
                            <Pause className='size-4 fill-current' />
                        </button> : <button
                            type='button' aria-label={search.checking ? 'Checking search' : queueOnly || awaitingResponse ? 'Queue message' : 'Send'}
                            aria-describedby={showModelStarting
                                ? 'ai-model-availability'
                                : blockedReason || queueOnly ? 'ai-composer-blocked-reason' : undefined}
                            title={
                                blockedReason || (queueOnly || awaitingResponse ? 'Add message to queue' : 'Send (Enter)')
                            }
                            disabled={search.checking || blocked || busy || (!value.trim() && !promptFiles?.length)}
                            onClick={search.submit}
                            className={[
                                'mb-1 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ui-text text-ui-canvas',
                                'transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45',
                            ].join(' ')}
                        >
                            {busy || search.checking
                                ? <LoaderCircle className='h-4 w-4 animate-spin' />
                                : <ArrowUp className='h-4 w-4 stroke-[2.8]' />}
                        </button>}
                    </div>
                    <div className='flex flex-wrap items-center gap-1.5 px-3 pb-2 pt-1'>
                        <ChatComposerAttachments
                            files={promptFiles} isAuthenticated={isAuthenticated}
                            onFilesChange={onPromptFilesChange}
                        />
                        {attachmentProgress && <span role='status' aria-live='polite'
                            className='inline-flex items-center gap-2 px-1 text-[11px] text-ui-muted'>
                            <LoaderCircle className='size-3 animate-spin'/>
                            <span>Uploading {prettyBytes(attachmentProgress.loadedBytes)} / {
                                prettyBytes(attachmentProgress.totalBytes)}</span>
                            <span aria-hidden className='h-1 w-20 overflow-hidden rounded-full bg-ui-muted/20'>
                                <span className='block h-full rounded-full bg-ui-primary transition-[width]'
                                    style={{ width: `${progressPercent(attachmentProgress)}%` }}/>
                            </span>
                            <button type='button' onClick={onCancelUpload} aria-label='Cancel upload'
                                className='grid size-5 place-items-center rounded-full hover:bg-ui-muted/15 hover:text-ui-text'>
                                <X size={13}/>
                            </button>
                        </span>}
                        {requestControls}
                        <div className='ml-auto flex shrink-0 items-center gap-2'>
                            {canUseChatGPT
                                ? (
                                    <label className='relative inline-flex h-9 items-center'>
                                        <select
                                            aria-label='Assistant for this conversation'
                                            value={provider}
                                            onChange={event => onProviderChange(event.target.value as typeof provider)}
                                            className={[
                                                'h-9 max-w-36 appearance-none rounded-full border border-ui-border bg-ui-raised py-0 pl-3',
                                                'pr-8 text-xs font-medium text-ui-text outline-none transition focus:border-ui-primary/60',
                                                'focus:ring-2 focus:ring-ui-primary/15',
                                            ].join(' ')}
                                        >
                                            <option value='hanasand'>Hanasand GPT</option>
                                            <option value='chatgpt'>ChatGPT</option>
                                        </select>
                                        <ChevronDown
                                            aria-hidden='true'
                                            className='pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-ui-muted'
                                        />
                                    </label>
                                )
                                : null}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}

function prettyBytes(bytes: number) {
    return bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function progressPercent(progress: { loadedBytes: number, totalBytes: number }) {
    return progress.totalBytes ? 100 * progress.loadedBytes / progress.totalBytes : 0
}
