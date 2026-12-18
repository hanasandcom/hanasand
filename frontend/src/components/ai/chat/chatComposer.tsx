import { useCommandSearch } from '@/components/header/siteSearch/CommandSearch'
import { ArrowUp, ChevronDown, LoaderCircle } from 'lucide-react'
import ChatComposerAttachments from './chatComposerAttachments'
import { ThinkingIndicator } from './ThinkingIndicator'
import { useEffect, useRef } from 'react'
import Link from 'next/link'
import type { ReactNode } from 'react'
import type { QueuedPromptDisplay } from '../workbench/promptQueue'
import { QueuedPromptList } from './QueuedPromptList'

export function ChatComposer({
    value,
    blockedReason,
    modelAvailable,
    awaitingResponse,
    readOnly,
    provider,
    canUseChatGPT,
    isAuthenticated,
    promptFiles,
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
    awaitingResponse: boolean;
    readOnly: boolean;
    provider: 'hanasand' | 'chatgpt';
    canUseChatGPT: boolean;
    isAuthenticated: boolean;
    promptFiles: FileList | null;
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
    const blocked = Boolean(blockedReason) || !modelAvailable
    const search = useCommandSearch(value, Boolean(promptFiles?.length), onSend, blocked || promptBusy, () => onChange(''))
    useEffect(() => {
        const textarea = textareaRef.current
        if (!textarea) return
        if (textarea.closest('[aria-label="Hanasand AI command composer"]')) textarea.focus()
        textarea.style.height = 'auto'
        textarea.style.height = `${Math.min(textarea.scrollHeight, 192)}px`
    }, [value])

    return (
        <div className='relative z-10 bg-ui-canvas px-3 pb-4 pt-3 md:px-8 md:pb-6'>
            <div className='mx-auto max-w-4xl'>
                {search.list}
                {!isAuthenticated
                    ? (
                        <p className='mb-2 text-center text-xs text-ui-muted'>
                            <Link
                                href='/login'
                                className='font-medium text-ui-muted underline underline-offset-2 hover:text-ui-text'
                            >
                                Sign in
                            </Link>
                            {' '}to save chats and keep your history on other devices.
                        </p>
                    )
                    : null}
                {promptError
                    ? (
                        <p
                            role='alert'
                            className='mb-2 rounded-xl border border-ui-danger/30 bg-ui-panel px-4 py-2 text-sm text-ui-text'
                        >
                            {promptError}
                        </p>
                    )
                    : null}
                {blockedReason
                    ? (
                        <p
                            id='ai-composer-blocked-reason'
                            className='mb-2 px-3 text-xs text-ui-muted'
                        >
                            {blockedReason === 'Thinking' ? <ThinkingIndicator /> : blockedReason}
                        </p>
                    )
                    : null}
                <QueuedPromptList
                    queuedPrompts={queuedPrompts}
                    onMove={onMoveQueuedPrompt}
                    onEdit={onEditQueuedPrompt}
                    onDelete={onDeleteQueuedPrompt}
                    onSendNext={onSendQueuedPromptNext}
                />
                <div
                    className={[
                        'rounded-3xl border border-ui-border bg-ui-panel shadow-lg shadow-black/10 transition',
                        'focus-within:border-ui-border focus-within:ring-2 focus-within:ring-ui-border/40',
                    ].join(' ')}
                >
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
                                    onSend()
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
                        <button
                            type='button'
                            aria-label={awaitingResponse ? 'Queue message' : 'Send'}
                            aria-describedby={blockedReason ? 'ai-composer-blocked-reason' : undefined}
                            title={
                                blockedReason || (!modelAvailable
                                    ? 'Reconnecting…'
                                    : awaitingResponse ? 'Add message to queue' : 'Send (Enter)')
                            }
                            disabled={blocked || promptBusy || (!value.trim() && !promptFiles?.length)}
                            onClick={onSend}
                            className={[
                                'mb-1 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ui-text text-ui-canvas',
                                'transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45',
                            ].join(' ')}
                        >
                            {promptBusy
                                ? <LoaderCircle className='h-4 w-4 animate-spin' />
                                : <ArrowUp className='h-4 w-4 stroke-[2.8]' />}
                        </button>
                    </div>
                    <div className='flex flex-wrap items-center gap-1.5 px-3 pb-2 pt-1'>
                        <ChatComposerAttachments
                            files={promptFiles} isAuthenticated={isAuthenticated}
                            onFilesChange={onPromptFilesChange}
                        />
                        {requestControls}
                        <div className='ml-auto flex shrink-0 items-center gap-2'>
                            {canUseChatGPT
                                ? (
                                    <label className='relative inline-flex h-9 items-center'>
                                        <span className='sr-only'>
                                            Assistant for this conversation
                                        </span>
                                        <select
                                            aria-label='Assistant for this conversation'
                                            value={provider}
                                            onChange={(event) =>
                                                onProviderChange(
                                                    event.target.value as 'hanasand' | 'chatgpt',
                                                )}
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
