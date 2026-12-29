import {ArrowDown,CornerDownRight,MapPin} from 'lucide-react'
import {ReportPanel} from './ReportComponents'
import type {BrowserReport} from './reportTypes'
import {navigationSteps,address} from './navigationSteps'

export function NavigationTimeline({report}: {report: BrowserReport}){
    const {steps,redirects,truncated}=navigationSteps(report)
    if(!steps.length)return null
    return <ReportPanel title={redirects?'Redirects':'Navigation'} count={redirects||steps.length}>
        {truncated && <p className='text-xs text-ui-muted'>Earlier responses were omitted.</p>}
        <ol className='pb-2 text-sm'>
            {steps.map((step,i)=>{
                const {host,path,scheme}=address(step.url)
                const previous=step.redirectedFrom ? address(step.redirectedFrom) : undefined
                const changed=previous && previous.host!==host
                const Icon=step.redirectedFrom?CornerDownRight:i===0?MapPin:ArrowDown
                return <li key={i} className='relative grid min-w-0 grid-cols-[1rem_minmax(0,1fr)_auto] items-start gap-3 py-3'>
                    {i<steps.length-1 && <span className='absolute bottom-0 left-2 top-8 border-l border-ui-border'/>}
                    <Icon className='mt-0.5 size-4 text-ui-muted' aria-hidden/>
                    <div className='min-w-0 [overflow-wrap:anywhere]'>
                        <span className='text-xs text-ui-muted'>{scheme && scheme+'://'}</span><b className='font-medium'>{host}</b>
                        {path && path!=='/' && <div className='max-h-20 overflow-auto text-xs text-ui-muted'>{path}</div>}
                        <div className='mt-1 flex flex-wrap gap-x-2 text-xs text-ui-muted'>
                            {step.redirectedFrom && <span>{changed?'From '+previous?.host:'Redirect'}</span>}
                            {previous?.scheme==='https' && scheme==='http' && <span className='text-ui-warning'>HTTPS to HTTP</span>}
                            {step.title && <span>{step.title}</span>}
                            {step.at && <time dateTime={step.at}>{new Date(step.at).toLocaleTimeString()}</time>}
                        </div>
                    </div>
                    <div className='text-right text-xs tabular-nums'>
                        {step.status && <span className={step.status>=400?'text-ui-warning':'text-ui-text'}>{step.status}</span>}
                        {step.durationMs!==undefined && <div className='mt-1 text-ui-muted' title='Time to first byte'>{step.durationMs} ms</div>}
                    </div>
                </li>
            })}
        </ol>
        {steps.some(s=>s.durationMs!==undefined) && <p className='text-xs text-ui-muted'>Times show the wait for the first byte of each response.</p>}
    </ReportPanel>
}
