import type { AttachmentReference } from './attachmentCitation'
import { previousAttachmentRecords } from '../workbench/previousAttachments'
import { namedSources } from '../workbench/attachmentSelection'
import { useRef, useState } from 'react'
import ChatComposerAttachments from './chatComposerAttachments'
import { VoiceInput } from './VoiceInput'
import { ChatMessageAttachments } from './chatMessageAttachments'
import { ArrowUp, Pause } from 'lucide-react'
import type { Agent } from './groupAgents'
import { MarkdownBlock } from './chatMarkdown'

export type AgentSend = (history: AIConversationMessage[],
    prompt: string, files: File[], thread: string, submitted: () => void) => Promise<void>

export function agentHistory(agent: Agent, parent: string, messages: AIConversationMessage[]) {
    const thread = JSON.stringify([parent, agent.number])
    const turns = messages.filter(m => m.metadata?.agentThread === thread && m.role !== 'tool')
    const parentIndex = messages.findIndex(message => message.id === parent)
    const prior = messages.slice(0, Math.max(0, parentIndex))
    const parentRequest = prior.findLast(message => message.role === 'user' && !message.metadata?.agentThread)
    const seed = (role: 'user' | 'assistant', content: string, files?: unknown): AIConversationMessage => ({
        role, content,
        metadata: { agentThread: thread, ...(files ? { files } : {}) },
        id: thread + role, createdAt: new Date(agent.start || 0).toISOString(),
    })
    const attached = previousAttachmentRecords(parentRequest ? [parentRequest] : [])
    const available = attached.length ? attached : namedSources(previousAttachmentRecords(prior), parentRequest?.content || '')
    const parentFiles = available.length ? namedSources(available, agent.label) : undefined
    return { thread, turns, history: [seed('user', agent.label, parentFiles), seed('assistant', agent.reply || ''), ...turns] }
}

export function AgentTurns({ turns, reference, onAttachmentReference }: {
    turns: AIConversationMessage[], reference?: AttachmentReference, onAttachmentReference?: (value: AttachmentReference) => void
}) {
    return turns.map(turn => <article key={turn.id} className={turn.role === 'user'
        ? 'ml-auto w-fit max-w-[85%] rounded-2xl bg-ui-raised px-4 py-3' : 'text-left'}>
        <ChatMessageAttachments files={turn.metadata?.files} reference={reference} />
        <MarkdownBlock content={turn.content || (turn.role === 'user' ? '' : turn.pending ? 'Thinking…' : 'No reply received.')}
            assistant={turn.role === 'assistant'} onAttachmentReference={onAttachmentReference} />
    </article>)
}

export function Followup({ context, send, busy, number, stop }: {
    stop?: () => void, context: ReturnType<typeof agentHistory>, send: AgentSend, busy: boolean, number: number
}) {
    const [value, edit] = useState('')
    const [files, attach] = useState<FileList | null>(null)
    const [error, fail] = useState(false)
    const lock = useRef(false)
    const [sending, setSending] = useState(false)
    return <form className='mt-3' onSubmit={async event => {
        event.preventDefault()
        if (lock.current || busy || (!value.trim() && !files?.length)) return
        lock.current = true
        setSending(true)
        fail(false)
        let sent = false
        try {
            await send(context.history, value.trim(), Array.from(files || []), context.thread, () => {
                sent = true
                edit('')
                attach(null)
            })
        } finally {
            fail(!sent)
            lock.current = false
            setSending(false)
        }
    }}>
        <div className='flex items-end gap-2 rounded-3xl border border-ui-border bg-ui-raised p-2 focus-within:border-ui-muted'>
            <textarea rows={1} value={value} readOnly={sending} placeholder={`Message Agent ${number}`}
                aria-label={`Message Agent ${number}`} onChange={event => edit(event.target.value)}
                className='field-sizing-content max-h-28 min-w-0 flex-1 resize-none bg-transparent px-2 py-1.5 outline-none'
                onKeyDown={event => {
                    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
                    event.preventDefault()
                    event.currentTarget.form?.requestSubmit()
                }} />
            {stop ? <button type='button' onClick={stop} aria-label='Stop agent' className='rounded-full bg-ui-text p-2 text-ui-panel'>
                <Pause size={16} /></button> : <button type='submit' aria-label='Send follow-up'
                disabled={busy || sending || (!value.trim() && !files?.length)}
                className='grid size-8 place-items-center rounded-full bg-ui-text text-ui-panel disabled:opacity-35'>
                <ArrowUp size={17} /></button>}
        </div>
        <div className='mt-1 flex flex-wrap items-center gap-1'>
            <ChatComposerAttachments files={files} isAuthenticated onFilesChange={attach} />
            <VoiceInput disabled={sending} onText={text => edit(old => [old, text].filter(Boolean).join(' '))} />
        </div>
        {error && <p role='alert' className='mt-2 text-xs text-ui-danger'>Message wasn’t sent. Your draft is still here.</p>}
    </form>
}
