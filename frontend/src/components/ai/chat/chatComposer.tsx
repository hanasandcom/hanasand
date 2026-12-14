import { ArrowDown, ArrowUp, Check, ChevronDown, FastForward, LoaderCircle, Pencil, Trash2, X } from 'lucide-react'
import ChatComposerAttachments from './chatComposerAttachments'
import { ThinkingIndicator } from './ThinkingIndicator'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import type { ReactNode } from 'react'
import type { QueuedPromptDisplay } from '../workbench/promptQueue'

const queueActionButtonClass =
    'grid h-7 w-7 shrink-0 place-items-center rounded-lg text-ui-muted hover:bg-ui-raised hover:text-ui-text'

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
    const [editingQueueId, setEditingQueueId] = useState<string | null>(null)
    const [editingQueuePrompt, setEditingQueuePrompt] = useState('')
    const blocked = Boolean(blockedReason) || !modelAvailable

    useEffect(() => {
        const textarea = textareaRef.current
        if (!textarea) return
        textarea.style.height = 'auto'
        textarea.style.height = `${Math.min(textarea.scrollHeight, 192)}px`
    }, [value])

    return (
        <div className='relative z-10 bg-ui-canvas px-3 pb-4 pt-3 md:px-8 md:pb-6'>
            <div className='mx-auto max-w-4xl'>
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
                {queuedPrompts.length ? <ol
                    aria-label='Queued messages'
                    className='mb-2 max-h-32 space-y-1.5 overflow-y-auto'
                >{queuedPrompts.map((queued, index) => <li
                    key={queued.id}
                    className='flex items-center gap-1.5 rounded-xl border border-ui-border bg-ui-panel px-2 py-1.5 text-xs'
                >
                    <span className='w-5 shrink-0 text-center text-ui-muted'>{index + 1}</span>
                    {editingQueueId === queued.id ? <>
                        <input
                            autoFocus
                            aria-label='Edit queued message'
                            value={editingQueuePrompt}
                            onChange={(event) => setEditingQueuePrompt(event.target.value)}
                            onKeyDown={(event) => {
                                if (event.key === 'Enter') {
                                    event.preventDefault()
                                    onEditQueuedPrompt(queued.id, editingQueuePrompt)
                                    setEditingQueueId(null)
                                }
                                if (event.key === 'Escape') setEditingQueueId(null)
                            }}
                            className={[
                                'min-w-0 flex-1 rounded-lg border border-ui-border bg-ui-canvas px-2 py-1',
                                'text-ui-text outline-none focus:border-ui-border/80',
                            ].join(' ')}
                        />
                        <button
                            type='button'
                            aria-label='Save queued message'
                            title='Save'
                            onClick={() => {
                                onEditQueuedPrompt(queued.id, editingQueuePrompt)
                                setEditingQueueId(null)
                            }}
                            className={queueActionButtonClass}
                        >
                            <Check className='h-3.5 w-3.5' />
                        </button>
                        <button
                            type='button'
                            aria-label='Cancel editing queued message'
                            title='Cancel'
                            onClick={() => setEditingQueueId(null)}
                            className={queueActionButtonClass}
                        >
                            <X className='h-3.5 w-3.5' />
                        </button>
                    </> : <>
                        <span className='min-w-0 flex-1 truncate text-ui-text' title={queued.prompt}>
                            {queued.prompt || 'Image message'}
                            {queued.attachmentCount ? (
                                <span className='ml-1 text-ui-muted'>
                                    · {queued.attachmentCount} image{queued.attachmentCount === 1 ? '' : 's'}
                                </span>
                            ) : null}
                        </span>
                        <button
                            type='button'
                            aria-label={`Move queued message ${index + 1} up`}
                            title='Move up'
                            disabled={index === 0}
                            onClick={() => onMoveQueuedPrompt(queued.id, 'up')}
                            className={`${queueActionButtonClass} disabled:opacity-30`}
                        >
                            <ArrowUp className='h-3.5 w-3.5' />
                        </button>
                        <button
                            type='button'
                            aria-label={`Move queued message ${index + 1} down`}
                            title='Move down'
                            disabled={index === queuedPrompts.length - 1}
                            onClick={() => onMoveQueuedPrompt(queued.id, 'down')}
                            className={`${queueActionButtonClass} disabled:opacity-30`}
                        >
                            <ArrowDown className='h-3.5 w-3.5' />
                        </button>
                        <button
                            type='button'
                            aria-label='Edit queued message'
                            title='Edit'
                            onClick={() => {
                                setEditingQueueId(queued.id)
                                setEditingQueuePrompt(queued.prompt)
                            }}
                            className={queueActionButtonClass}
                        >
                            <Pencil className='h-3.5 w-3.5' />
                        </button>
                        <button
                            type='button'
                            aria-label='Send this message next'
                            title='Send next, after the current reply'
                            onClick={() => onSendQueuedPromptNext(queued.id)}
                            className={queueActionButtonClass}
                        >
                            <FastForward className='h-3.5 w-3.5' />
                        </button>
                        <button
                            type='button'
                            aria-label='Delete queued message'
                            title='Delete'
                            onClick={() => onDeleteQueuedPrompt(queued.id)}
                            className={`${queueActionButtonClass} hover:text-ui-danger`}
                        >
                            <Trash2 className='h-3.5 w-3.5' />
                        </button>
                    </>}
                </li>)}</ol> : null}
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
                            onChange={(event) => onChange(event.target.value)}
                            onKeyDown={(event) => {
                                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                                    event.preventDefault()
                                    onSend()
                                }
                            }}
                            placeholder='Message…'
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
                            files={promptFiles}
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
