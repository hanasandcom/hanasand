'use client'

import { useEffect, useState } from 'react'
import { Bot, X, Flower2, Orbit, Atom, Hexagon, LoaderCircle } from 'lucide-react'

const portraits = [Bot, Flower2, Orbit, Atom, Hexagon]

type Agent = { reply?: string, number: number, label: string, start?: number, end?: number, failed?: boolean,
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
            if (typeof row.reply === 'string') agent.reply = row.reply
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
        <div className='flex min-w-0 items-center gap-2'>
            <div role='group' aria-label='Agent profiles' className='isolate flex min-w-0 overflow-x-auto p-1'>
                {agents.map(a => {
                    const Icon = portraits[(a.number - 1) % portraits.length]
                    const active = selected === a.number
                    return <button key={a.number} type='button' aria-expanded={active}
                        title={`Agent ${a.number} · ${status(a)}`} aria-label={`Agent ${a.number}, ${status(a)}, ${a.label}`}
                        onClick={() => select(active ? undefined : a.number)}
                        className={`relative -ml-2.5 flex size-10 shrink-0 items-center justify-center rounded-full
                            border-2 border-ui-panel bg-ui-raised first:ml-0 hover:z-10 hover:ring-1
                            focus-visible:z-20 aria-expanded:z-10 aria-expanded:ring-2 ${colors[(a.number - 1) % colors.length]}`}>
                        <Icon size={19} />
                        {a.failed ? <span className='absolute top-0 left-0 size-2 rounded-full bg-ui-danger' />
                            : pending && a.start && !a.end ? <LoaderCircle size={12} className='absolute top-0 left-0 animate-spin' />
                                : null}
                    </button>
                })}
            </div>
            <span className='shrink-0 text-ui-muted'>{agents.length} {agents.length === 1 ? 'agent' : 'agents'}</span>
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
            {agent.reply && <div className='mt-3 border-t border-ui-border pt-3 wrap-break-word whitespace-pre-wrap'>
                {agent.reply}
            </div>}
            {agent.tools.map((tool,i) => <div key={i} className='mt-3 flex justify-between gap-3 border-t border-white/10 pt-2'>
                <span>{tool.label}</span><span className='text-ui-muted'>{tool.state}</span>
            </div>)}
        </div>}
    </section>
}
