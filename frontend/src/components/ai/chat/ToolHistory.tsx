import { Check, ChevronDown, CircleAlert, Copy, LoaderCircle, Terminal, Wrench } from 'lucide-react'
import { WebActivity } from './WebActivity'
import { useEffect, useState, type ReactNode } from 'react'
import type { SafeToolActivity as Call } from './chatActivityResults'

function Disclosure({ title, children, timer }: { timer?: ReactNode, title: ReactNode, children: ReactNode }) {
    const [open, toggle] = useState(false)
    return <div>
        <div className='flex min-w-0 items-center gap-2'>
            <button type='button' aria-expanded={open} onClick={() => toggle(!open)}
                className='flex min-w-0 flex-1 items-center gap-2 py-1 text-left hover:text-ui-text'>
                {title}
                <ChevronDown size={14} className={'shrink-0 motion-safe:transition-transform ' + (open ? 'rotate-180' : '')} />
            </button>
            {timer}
        </div>
        <div inert={!open} className={'grid motion-safe:transition-[grid-template-rows,opacity] duration-200 ease-out ' +
            (open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0')}>
            <div className='min-h-0 overflow-hidden'>{children}</div>
        </div>
    </div>
}

function Duration({ calls }: { calls: Call[] }) {
    const running = calls.some(call => call.state === 'running')
    const [now, set] = useState(Date.now)
    useEffect(() => {
        if (!running) return
        const timer = window.setInterval(() => set(Date.now()), 1000)
        return () => clearInterval(timer)
    }, [running])
    const starts = calls.map(call => Number(call.startedAt)).filter(Number.isFinite)
    const ends = calls.map(call => Number(call.endedAt)).filter(Number.isFinite)
    if (!starts.length || (!running && !ends.length)) return null
    const ms = calls.reduce((sum, call) => {
        const end = call.state === 'running' ? now : call.endedAt
        if (typeof end !== 'number' || typeof call.startedAt !== 'number') return NaN
        return sum + Math.max(0, end - call.startedAt)
    }, 0)
    if (!Number.isFinite(ms)) return null
    return <span className='ml-auto shrink-0 tabular-nums'>{ms < 1000 ? ms + ' ms' : (ms / 1000).toFixed(1) + 's'}</span>
}

function Command({ item }: { item: Call }) {
    const [feedback, set] = useState('')
    const { command, output, truncated, timedOut, exitCode } = item.execution || {}
    return <>
        <div className='flex items-center justify-between border-b border-ui-border pb-2'>
            {item.label}
            {typeof command === 'string' && <button type='button' aria-label='Copy command' className='flex items-center gap-1'
                onClick={async () => {
                    try { await navigator.clipboard.writeText(command); set('Copied') }
                    catch { set('Copy failed') }
                    setTimeout(() => set(''), 1500)
                }}><Copy size={14} />{feedback}</button>}
        </div>
        <pre className='mt-2 max-h-64 overflow-auto whitespace-pre-wrap font-mono text-ui-text'>
            {typeof command === 'string' && '$ ' + command + '\n'}
            {truncated && '…\n'}{typeof output === 'string' && output}
        </pre>
        <div className='text-right'>{timedOut ? 'Timed out' : Number.isInteger(exitCode) ? 'Exit ' + exitCode :
            item.state === 'error' ? 'No exit status received' : null}</div>
    </>
}

function Step({ item }: { item: Call }) {
    const Icon = item.state === 'error' ? CircleAlert : item.state === 'running' ? LoaderCircle : Check
    const steps = Array.isArray(item.steps) ? item.steps.filter(step => typeof step === 'string').slice(-12) : []
    const command = item.execution?.command
    return <Disclosure title={<>
        <Icon size={14} aria-label={item.state} className={'shrink-0 ' + (item.state === 'running' ? 'motion-safe:animate-spin' : item.state === 'error' ? 'text-ui-warning' : 'text-ui-success')} />
        <span className='truncate'>{typeof command === 'string' ? command : item.label}</span>
        <Duration calls={[item]} />
    </>}>
        <div className='my-2 rounded-xl border border-ui-border bg-ui-raised p-3 leading-5 wrap-anywhere'>
            {item.webActivity || (item.state === 'error' && item.label === 'Using browser')
                ? <WebActivity data={item.webActivity} failed={item.state === 'error'} />
                : item.execution ? <Command item={item} /> : <>
                    {(steps.length ? steps : [item.label]).map((step, index) => <div key={index}>{step}</div>)}
                    {item.targets?.map(target => <div key={target.id} className='font-mono'>{target.name} {target.state}</div>)}
                </>}
            {!item.webActivity && item.state !== 'error' && <div className='text-right capitalize'>{item.state}</div>}
        </div>
    </Disclosure>
}

export function ToolHistory({ labels, children, timer }: { timer?: ReactNode, labels: Call[], children?: ReactNode }) {
    const shellOnly = labels.every(item => item.execution)
    const failed = labels.filter(item => item.state === 'error').length
    const groups: Call[][] = []
    for (const item of labels) {
        const last = groups.at(-1)
        if (item.execution && last?.[0].execution) last.push(item)
        else groups.push([item])
    }
    return <div className='text-xs text-ui-muted'>
        <Disclosure timer={timer} title={<>
            {children ? <span className='min-w-0 flex-1'>{children}</span> : (shellOnly ? <><Terminal size={14} />Ran {labels.length} {labels.length === 1 ? 'command' : 'commands'}</> : <><Wrench size={14} />{labels.length} tool {labels.length === 1 ? 'call' : 'calls'}</>)}
            {failed > 0 && <span className='shrink-0 text-ui-warning'>{failed} failed</span>}
        </>}>
            <div className='ml-1.5 mt-2 space-y-1 border-l border-ui-border pl-3'>
                {shellOnly ? labels.map(item => <Step key={item.id} item={item} />) : groups.map(group => group[0].execution ?
                    <Disclosure key={group[0].id} title={<>
                        <Terminal size={14} />{group.some(c => c.state === 'running') ? 'Running' : 'Ran'} {group.length} {group.length === 1 ? 'command' : 'commands'}
                        <Duration calls={group} />
                    </>}>
                        <div className='ml-1 border-l border-ui-border pl-3'>{group.map(item => <Step key={item.id} item={item} />)}</div>
                    </Disclosure> : <Step key={group[0].id} item={group[0]} />)}
                {labels.every(call => Number.isFinite(call.startedAt) && (call.state === 'running' || Number.isFinite(call.endedAt))) &&
                    <div className='flex justify-end pt-2 pr-[22px]'>
                        <span className='inline-flex items-center gap-2 border-t border-ui-border pt-1.5 font-medium text-ui-text'
                            title='Sum of individual tool durations, including parallel calls'>
                            Total <Duration calls={labels} />
                        </span>
                    </div>}
            </div>
        </Disclosure>
    </div>
}
