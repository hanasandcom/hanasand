'use client'

import type { AttachmentReference } from './attachmentCitation'
import { ChatMessageAttachments } from './chatMessageAttachments'
import { closePreview } from './previewMotion'
import { useEffect, useRef, useState } from 'react'
import { agentHistory, AgentTurns, Followup, type AgentSend } from './agentFollowup'
import { Clock, Bot, X, Flower2, Orbit, Atom, Hexagon } from 'lucide-react'

import { groupAgents, type Agent } from './groupAgents'
export { groupAgents } from './groupAgents'
import { JumpToLatest } from './jumpToLatest'
import { MarkdownBlock } from './chatMarkdown'
const time = (ms: number) => new Date(ms).toTimeString().slice(0,8)

const portraits = [Bot, Flower2, Orbit, Atom, Hexagon]

// Older turns stored each worker's answer in the assistant Markdown.
export function agentTranscript(content: string, activities: unknown) {
    const agents = groupAgents(activities)
    if (!agents.length) return { content, agents }
    const sections = [...content.matchAll(/^(?:\d+\.\s*)?\*\*Agent (\d+):?\*\*:?[ \t]*(?:\r?\n)?/gm)]
    if (sections.length !== agents.length || sections.some((m,i) => +m[1] !== i + 1 || !agents.some(a => a.number === i + 1))) {
        return { content, agents }
    }
    for (const [i, section] of sections.entries()) {
        const agent = agents.find(a => a.number === i + 1)!
        agent.reply ||= content.slice(section.index! + section[0].length, sections[i + 1]?.index).trim()
    }
    return { content: content.slice(0, sections[0].index).trim(), agents }
}

function TypingDots() {
    return <span aria-hidden='true' className='inline-flex items-center gap-0.5'>
        {[0, 1, 2].map(i => <span key={i} className='size-1 rounded-full bg-current motion-safe:animate-bounce'
            style={{ animationDelay: i * 140 + 'ms', animationDuration: '850ms' }} />)}
    </span>
}

const colors = ['text-pink-400','text-teal-400','text-amber-400','text-sky-400','text-violet-400']

export function AgentActivity({ agents, pending, messages = [], parent = '', send, stop, busy }: {
    stop?: () => void,
    agents: Agent[], pending?: boolean, messages?: AIConversationMessage[], parent?: string, send?: AgentSend, busy?: boolean
}) {
    const transcript = useRef<HTMLDivElement>(null)
    const dialog = useRef<HTMLDialogElement>(null)
    const [times, showTimes] = useState(false)
    const [citation, setCitation] = useState<{ thread: string, reference: AttachmentReference }>()
    const [selected, select] = useState<number>()
    const [now, tick] = useState(Date.now)
    const agent = agents.find(a => a.number === selected)
    const context = agent && agentHistory(agent, parent, messages)
    const reference = citation && citation.thread === context?.thread ? citation.reference : undefined
    const cite = (value: AttachmentReference) => {
        if (context) setCitation({ thread: context.thread, reference: value })
    }
    const last = context?.turns.at(-1)
    useEffect(() => {
        const box = transcript.current
        if (box && last) box.scrollTop = box.scrollHeight
    }, [last, selected])
    const running = Boolean(agent?.start && !agent.end && pending)
    useEffect(() => {
        if (!running) return
        tick(Date.now())
        const timer = setInterval(() => tick(Date.now()), 1000)
        return () => clearInterval(timer)
    }, [running])
    useEffect(() => {
        if (selected !== undefined) dialog.current?.showModal()
    }, [selected])
    if (!agents.length) return null
    const status = (a: Agent) => messages.some(m => m.pending && m.metadata?.agentThread === JSON.stringify([parent, a.number]))
        ? 'Running' : a.failed ? 'Failed' : a.end ? 'Finished' : !pending ? 'Interrupted' : a.start ? 'Running' : 'Queued'
    const elapsed = agent?.start && (agent.end || running) ? (Math.max(0, (agent.end || now) - agent.start) / 1000).toFixed(2) : undefined
    return <section aria-label='Agents' className='my-3 text-sm'>
        <div className='flex min-w-0 items-center gap-2'>
            <div role='group' aria-label='Agent profiles' className='isolate flex min-w-0 overflow-x-auto p-1'>
                {agents.map(a => {
                    const Icon = portraits[(a.number - 1) % portraits.length]
                    const active = selected === a.number
                    return <button key={a.number} type='button' aria-haspopup='dialog' aria-expanded={active}
                        title={`Agent ${a.number} · ${status(a)}`} aria-label={`Agent ${a.number}, ${status(a)}`}
                        onClick={() => select(active ? undefined : a.number)}
                        className={`relative -ml-2.5 flex size-10 shrink-0 items-center justify-center rounded-full
                            border border-ui-border bg-ui-raised shadow-[-3px_1px_5px_rgba(0,0,0,0.72)]
                            ring-1 ring-inset ring-white/10 first:ml-0 hover:z-10 hover:ring-current
                            focus-visible:z-20 aria-expanded:z-10 aria-expanded:ring-2 aria-expanded:ring-current
                            ${colors[(a.number - 1) % colors.length]}`}>
                        <Icon size={19} className={pending && a.start && !a.end ? '-translate-y-1' : ''} />
                        {a.failed ? <span className='absolute top-0 left-0 size-2 rounded-full bg-ui-danger' />
                            : pending && a.start && !a.end ? <span className='absolute bottom-1.5 flex'><TypingDots /></span>
                                : null}
                    </button>
                })}
            </div>
            <span className='shrink-0 text-ui-muted'>{agents.length} {agents.length === 1 ? 'agent' : 'agents'}</span>
        </div>
        {agent && <dialog ref={dialog} onCancel={event => { event.preventDefault(); closePreview(dialog.current) }} aria-label={`Agent ${agent.number} history`}
            onClose={() => { showTimes(false); setCitation(undefined); select(undefined) }}
            onClick={event => { if (event.target === event.currentTarget) closePreview(dialog.current) }}
            className='motion-safe:transition-[opacity,transform,translate,scale] motion-safe:duration-200 motion-safe:ease-out motion-safe:starting:opacity-0 motion-safe:starting:translate-y-2 motion-safe:starting:scale-[.97] m-auto max-h-[80dvh] w-[calc(100%_-_2rem)] max-w-xl overflow-y-auto rounded-3xl border
                border-ui-border bg-ui-panel text-ui-text shadow-xl backdrop:bg-ui-backdrop'>
            <div className='p-5'>
                <header className='flex items-center justify-between'>
                    <strong>Agent {agent.number} · {status(agent)}</strong>
                    <button type='button' aria-label='Close agent details' onClick={() => closePreview(dialog.current)}
                        className='rounded-full p-2 hover:bg-ui-raised'><X size={18} /></button>
                </header>
                {elapsed && <button type='button' onClick={() => showTimes(!times)} aria-expanded={times}
                    className='mt-3 flex items-center gap-1.5 text-xs text-ui-muted tabular-nums hover:text-ui-text'>
                    <Clock size={14} /> {elapsed}s
                    {times && agent.start && <span>{time(agent.start)} → {agent.end ? time(agent.end) : 'Now'}</span>}
                </button>}
                <div className='relative mt-4 border-t border-ui-border'>
                    <div ref={transcript} className='max-h-[42dvh] overflow-y-auto overscroll-contain'>
                        <div className='space-y-6 py-4 pr-2'>
                            <article aria-label='Main agent' className='ml-auto w-fit max-w-[85%] rounded-2xl bg-ui-raised px-4 py-3.5 text-ui-text'>
                                <ChatMessageAttachments files={context?.history[0].metadata?.files} reference={reference} />
                                <p className='whitespace-pre-wrap wrap-break-word'>{agent.label}</p>
                            </article>
                            {agent.tools.map((tool,i) => <div key={i} className='flex justify-between gap-3 text-xs text-ui-muted'>
                                <span>{tool.label}</span><span>{tool.state}</span>
                            </div>)}
                            <article aria-label={`Agent ${agent.number}`} className='mr-auto text-left text-ui-text'>
                                {agent.reply && (running
                                    ? <p className='whitespace-pre-wrap wrap-break-word text-[15px] leading-7'>{agent.reply}</p>
                                    : <MarkdownBlock content={agent.reply} assistant onAttachmentReference={cite} />)}
                                {running && <span role='status' aria-label='Writing' className='inline-flex py-2 text-ui-muted'><TypingDots /></span>}
                            </article>
                            {context && <AgentTurns turns={context.turns} reference={reference} onAttachmentReference={cite} />}
                        </div>
                    </div>
                    <JumpToLatest container={transcript} showAfterPixels={1} conversationId={String(agent.number)} />
                </div>
                {send && context && !running && <Followup key={context.thread} context={context} send={send}
                    stop={last?.pending ? stop : undefined} busy={!!busy} number={agent.number} />}
            </div>
        </dialog>}
    </section>
}
