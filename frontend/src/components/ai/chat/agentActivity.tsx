'use client'

import { useEffect, useState } from 'react'
import { Bot, X, Check, AlertCircle, LoaderCircle } from 'lucide-react'

type Agent = { number: number, label: string, start?: number, end?: number, failed?: boolean,
    tools: { label: string, state: string }[] }

export function groupAgents(rows: unknown) {
    const agents = new Map<number, Agent>()
    if (Array.isArray(rows)) for (const row of rows) {
        if (typeof row?.id !== 'string' || typeof row.label !== 'string') continue
        const match = /^agent-([1-9]|1\d|20)-(queued|start|end|tool)-(\d+)$/.exec(row.id)
        if (!match) continue
        const [, id, phase, value] = match
        const agent: Agent = agents.get(+id) || { number: +id, label: row.label, tools: [] }
        if (phase === 'start') agent.start = +value
        if (phase === 'end') {
            agent.end = +value
            agent.failed = row.state === 'error'
        }
        if (phase === 'tool') agent.tools.push({ label: row.label, state: row.state })
        agents.set(+id, agent)
    }
    return Array.from(agents.values())
}

const colors = ['text-pink-400','text-teal-400','text-amber-400','text-sky-400','text-violet-400']

export function AgentActivity({ activities, pending }: { activities: unknown, pending?: boolean }) {
    const agents = groupAgents(activities)
    const [selected, select] = useState<number>()
    const [now, tick] = useState(Date.now)
    const agent = agents.find(a => a.number === selected)
    const running = Boolean(agent?.start && !agent.end && pending)
    useEffect(() => {
        if (!running) return
        tick(Date.now())
        const timer = setInterval(() => tick(Date.now()), 1000)
        return () => clearInterval(timer)
    }, [running])
    if (!agents.length) return null
    const status = (a: Agent) => a.failed ? 'Failed' : a.end ? 'Finished' : !pending ? 'Interrupted' : a.start ? 'Running' : 'Queued'
    const elapsed = agent?.start && (agent.end || running) ? Math.max(0, Math.floor(((agent.end || now) - agent.start) / 1000)) : undefined
    return <section aria-label='Agents' className='my-3 text-sm'>
        <div className='flex flex-wrap items-center gap-1.5'>
            {agents.map(a => <button key={a.number} type='button' aria-expanded={selected === a.number}
                title={a.label} aria-label={`Agent ${a.number}, ${status(a)}, ${a.label}`}
                onClick={() => select(selected === a.number ? undefined : a.number)}
                className={`relative flex size-10 items-center justify-center rounded-full border border-white/15
                    hover:bg-white/10 aria-expanded:bg-white/15 ${colors[(a.number - 1) % colors.length]}`}>
                <Bot size={19} /><span className='absolute bottom-0 right-0 text-[10px]'>{a.number}</span>
                <span className='absolute -top-0.5 left-0'>
                    {a.failed ? <AlertCircle size={12} className='text-red-400' /> : a.end ? <Check size={12} />
                        : pending && a.start ? <LoaderCircle size={12} className='animate-spin' /> : null}
                </span>
            </button>)}
            <span className='ml-1 text-ui-muted'>{agents.length} {agents.length === 1 ? 'agent' : 'agents'}</span>
        </div>
        {agent && <div className='mt-2 rounded-2xl border border-white/15 p-4'>
            <div className='flex items-center justify-between'><strong>Agent {agent.number} · {status(agent)}</strong>
                <button type='button' aria-label='Close agent details' onClick={() => select(undefined)}><X size={18} /></button></div>
            <p className='my-2 wrap-break-word'>{agent.label}</p>
            <div className='text-xs text-ui-muted'>
                {agent.start && <>Started {new Date(agent.start).toLocaleTimeString()}</>}
                {agent.end && <> · Stopped {new Date(agent.end).toLocaleTimeString()}</>}
                {elapsed !== undefined && <> · {Math.floor(elapsed / 60)}m {elapsed % 60}s</>}
            </div>
            {agent.tools.map((tool,i) => <div key={i} className='mt-3 flex justify-between gap-3 border-t border-white/10 pt-2'>
                <span>{tool.label}</span><span className='text-ui-muted'>{tool.state}</span>
            </div>)}
        </div>}
    </section>
}
