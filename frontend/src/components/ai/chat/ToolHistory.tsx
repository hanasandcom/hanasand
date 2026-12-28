import { Check, ChevronDown, CircleAlert, LoaderCircle, Wrench } from 'lucide-react'
import type { SafeToolActivity } from './chatActivityResults'

export function ToolHistory({ labels, children }: { labels: SafeToolActivity[], children?: React.ReactNode }) {
    const failed = labels.filter(item => item.state === 'error').length
    return <details className='group/history text-xs text-ui-muted'>
            <summary className='flex cursor-pointer list-none items-center gap-2 py-1 hover:text-ui-text [&::-webkit-details-marker]:hidden'>
                {children || <><Wrench size={14} />{labels.length} tool {labels.length === 1 ? 'call' : 'calls'}</>}
                {failed > 0 && <span className='shrink-0 text-ui-warning'>{failed} failed</span>}
                <ChevronDown size={14} className='shrink-0 motion-safe:transition-transform group-open/history:rotate-180' />
            </summary>
            <div className='ml-1.5 mt-2 space-y-1 border-l border-ui-border pl-3'>
                {labels.map(item => {
                    const Icon = item.state === 'error' ? CircleAlert : item.state === 'running' ? LoaderCircle : Check
                    const steps = Array.isArray(item.steps) ? item.steps.filter(step => typeof step === 'string').slice(-12) : []
                    return <details key={item.id} className='group/call'>
                        <summary className='flex cursor-pointer list-none items-center gap-2 py-1 hover:text-ui-text [&::-webkit-details-marker]:hidden'>
                            <Icon size={14} aria-label={item.state} className={item.state === 'running' ? 'motion-safe:animate-spin' : item.state === 'error' ? 'text-ui-warning' : 'text-ui-success'} />
                            <span className='truncate'>{item.label}</span>
                            <ChevronDown size={12} className='shrink-0 group-open/call:rotate-180' />
                        </summary>
                        <div className='my-2 max-h-60 overflow-auto rounded-xl border border-ui-border bg-ui-raised p-3 leading-5 wrap-anywhere'>
                            {(steps.length ? steps : [item.label]).map((step, index) => <div key={index}>{step}</div>)}
                            {item.targets?.map(target => <div key={target.id} className='font-mono'>{target.name} {target.state}</div>)}
                            <div className='mt-1 text-right capitalize'>{item.state}</div>
                        </div>
                    </details>
                })}
            </div>
        </details>
}
