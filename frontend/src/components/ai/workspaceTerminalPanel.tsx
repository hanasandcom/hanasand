'use client'

import { useEffect, useState } from 'react'
import { Server, Terminal } from 'lucide-react'

type TerminalEntry = {
    id: string
    name: string
    kind: string
    state: string
    output: string
}

export function WorkspaceTerminalPanel({ messages }: { messages: AIConversationMessage[] }) {
    const entries = messages.flatMap((message, index): TerminalEntry[] => {
        const metadata = message.metadata || {}
        if (!isTerminalMessage(message)) return []
        const targets = Array.isArray(metadata.targets)
            ? metadata.targets.filter((target): target is Record<string, unknown> => Boolean(target && typeof target === 'object'))
            : []
        if (targets.length) return targets.map((target, targetIndex) => {
            const name = firstString(target.name, target.hostname, target.vmName, target.hostName) || `Target ${targetIndex + 1}`
            const kind = firstString(target.kind, target.type, target.targetType) || 'host'
            const id = firstString(target.id, target.hostId, target.vmId) || `${message.id}-${targetIndex}`
            return {
                id,
                name,
                kind,
                state: firstString(target.state, metadata.toolState) || 'ready',
                output: firstString(target.output, target.detail, message.content),
            }
        })
        return [{
            id: firstString(metadata.targetId, metadata.terminalId, metadata.hostId, metadata.vmId) || message.id,
            name: firstString(metadata.targetName, metadata.hostName, metadata.vmName, metadata.shareName, metadata.shareId)
                || `${targetKind(metadata)} ${index + 1}`,
            kind: targetKind(metadata),
            state: firstString(metadata.toolState) || 'completed',
            output: message.content,
        }]
    })
    const [selectedId, setSelectedId] = useState<string | null>(entries.at(-1)?.id || null)
    const selected = entries.find((entry) => entry.id === selectedId) || entries.at(-1) || null

    useEffect(() => {
        if (entries.length && !entries.some((entry) => entry.id === selectedId)) setSelectedId(entries.at(-1)?.id || null)
    }, [entries.length, entries.at(-1)?.id, selectedId])

    return <section aria-label='Terminal tabs' className='min-w-0 space-y-3'>
        <div className='flex items-center justify-between gap-2'>
            <h3 className='text-sm font-medium text-ui-text'>Terminals</h3>
            <span className='text-xs text-ui-muted'>{entries.length} open</span>
        </div>
        {entries.length ? <>
            <div role='tablist' aria-label='Open VM and host terminals' className='flex min-w-0 gap-1 overflow-x-auto pb-1'>
                {entries.map((entry) => <button
                    key={entry.id}
                    type='button'
                    role='tab'
                    aria-selected={selected?.id === entry.id}
                    onClick={() => setSelectedId(entry.id)}
                    className={[
                        'max-w-40 shrink-0 truncate rounded-md px-2.5 py-2 text-xs',
                        selected?.id === entry.id
                            ? 'bg-ui-panel text-ui-text outline outline-ui-border'
                            : 'text-ui-muted hover:bg-ui-panel hover:text-ui-text',
                    ].join(' ')}
                >
                    {entry.name}
                </button>)}
            </div>
            {selected ? <article className='min-w-0 overflow-hidden rounded-lg bg-ui-panel outline outline-ui-border'>
                <div className='flex min-w-0 items-center gap-2 border-b border-ui-border/70 px-3 py-2 text-xs text-ui-muted'>
                    {selected.kind === 'host' || selected.kind === 'vm'
                        ? <Server className='h-3.5 w-3.5 shrink-0' />
                        : <Terminal className='h-3.5 w-3.5 shrink-0' />}
                    <span className='truncate'>{selected.kind} · {selected.name}</span>
                    <span className='ml-auto shrink-0'>{selected.state}</span>
                </div>
                <pre className={[
                    'max-h-[55dvh] min-h-40 overflow-auto whitespace-pre-wrap wrap-break-word p-3',
                    'font-mono text-[11px] leading-5 text-ui-text',
                ].join(' ')}>
                    {selected.output || 'Waiting for terminal output…'}
                </pre>
            </article> : null}
        </> : <p className={[
            'rounded-lg bg-ui-panel p-3 text-xs leading-5 text-ui-muted',
        ].join(' ')}>
            VM, host and repository terminals opened in this chat will appear here.
        </p>}
    </section>
}

function isTerminalMessage(message: AIConversationMessage) {
    const metadata = message.metadata || {}
    const tool = typeof metadata.tool === 'string' ? metadata.tool : ''
    return tool.includes('terminal') || tool.includes('host') || tool.includes('vm')
        || metadata.targetType === 'host' || metadata.targetType === 'vm'
        || (metadata.agentTool === true && /(host|vm|terminal)/i.test(message.content))
        || typeof metadata.terminalTarget === 'string'
        || (typeof metadata.agentToolName === 'string' && /host|vm|terminal/i.test(metadata.agentToolName))
}

function targetKind(metadata: Record<string, unknown>) {
    const kind = firstString(metadata.targetType, metadata.kind)
    if (kind === 'host' || kind === 'vm') return kind
    const tool = firstString(metadata.tool, metadata.agentToolName).toLowerCase()
    if (tool.includes('host')) return 'host'
    if (tool.includes('vm')) return 'vm'
    return 'repository terminal'
}

function firstString(...values: unknown[]) {
    return values.find((value): value is string => typeof value === 'string' && value.trim().length > 0) || ''
}
