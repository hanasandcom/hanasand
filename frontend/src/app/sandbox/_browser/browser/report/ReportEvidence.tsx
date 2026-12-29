import {CapturedSource} from './CapturedSource'
import {useState} from 'react'
import {AlertTriangle, Info, CircleAlert} from 'lucide-react'
import {ReportPanel, type NetworkRequestRow} from './ReportComponents'
import type {BrowserReport} from './reportTypes'

export function capturedSources(report: BrowserReport) {
    const pages=new Map<string,string>()
    for(const c of report.captures || []) {
        const html=c.evidence?.sourceCode
        if(c.kind!=='tool' && html?.trim()) pages.set(c.url || report.target || 'Page',html)
    }
    return [...pages]
}

export function findings(report: BrowserReport, logs: string[]) {
    const observations=new Set<string>()
    for(const capture of report.captures || []) {
        if(capture.kind==='tool') continue
        const html=capture.evidence?.sourceCode || ''
        const sample=html+'\n'+(capture.evidence?.textExcerpt || '')
        for(const field of html.match(/navigator\.(?:userAgentData|platform|webdriver|userAgent)\b/g)||[])observations.add('Device check · '+field)
        if(/\b(?:powershell|pwsh)(?:\.exe)?\b/i.test(sample)){
            if(/(?:invoke-webrequest|invoke-restmethod|downloadstring|start-bitstransfer|\biwr\b|\birm\b)/i.test(sample) && /(?:invoke-expression|\biex\b|start-process)/i.test(sample))
                observations.add('Possible dropper · PowerShell download and execution terms appear together. Execution was not observed by this check.')
            else observations.add('PowerShell reference · Review the page before following any command instructions.')
        }
    }
    if(logs.some(line=>/\b(?:powershell|pwsh)(?:\.exe)?\b/i.test(line))) observations.add('PowerShell reference in console output')
    return [...observations]
}

function LogFeed({logs}: {logs: string[]}) {
    return <ol className='max-h-96 divide-y divide-ui-border overflow-auto text-sm'>
        {logs.map((line,i)=>{
            const match=/^\[([^\]]+)\]\s*/.exec(line)
            const level=match?.[1] || 'log'
            const message=line.slice(match?.[0].length || 0)
            const location=/ \((https?:\/\/[^\s]+)\)$/.exec(message)
            const Icon=/error/i.test(level)?CircleAlert:/warn/i.test(level)?AlertTriangle:Info
            return <li key={i} className='flex items-start gap-3 py-3'>
                <Icon className={'mt-0.5 size-4 shrink-0 '+(Icon===Info?'text-ui-muted':'text-ui-warning')}/>
                <div className='min-w-0 [overflow-wrap:anywhere]'>
                    <div className='text-xs capitalize text-ui-muted'>{level}</div>
                    <p className='whitespace-pre-wrap'>{message.slice(0,location?.index)}</p>
                    {location && <p className='mt-1 text-xs text-ui-muted'>{location[1]}</p>}
                </div>
            </li>
        })}
    </ol>
}

export function ReportEvidence({report,logs,requests}: {report: BrowserReport; logs: string[]; requests: NetworkRequestRow[]}) {
    const pages=capturedSources(report)
    const [index,setIndex]=useState(0)
    const selected=pages[index] || pages[0]
    const timed=requests.filter(r=>Number.isFinite(r.durationMs) && (r.durationMs ?? -1) >= 0).sort((a,b)=>b.durationMs!-a.durationMs!)
    const max=timed[0]?.durationMs || 1
    return <>
        <ReportPanel title='Logs' warning={findings({},logs).join(' · ')} count={logs.length}><LogFeed logs={logs}/></ReportPanel>
        <ReportPanel title='Load times' count={timed.length}>
            <ol aria-label='Request durations, slowest first' className='max-h-80 divide-y divide-ui-border/40 overflow-auto text-xs'>
                {timed.map((r,i)=>{
                    let host='',file=r.url
                    try {
                        const u=new URL(r.url!)
                        host=u.hostname
                        file=u.pathname.split('/').filter(Boolean).at(-1)||host
                    }catch{ /* Preserve partial URLs. */ }
                    return <li key={i} className='grid grid-cols-[minmax(0,1fr)_22%_4rem] items-center gap-3 py-2'>
                        <span title={r.url} className='grid min-w-0 gap-0.5'>
                            <span className='truncate text-ui-text'>{file}</span>
                            {host && host!==file && <span className='truncate text-[11px] text-ui-muted'>{host}</span>}
                        </span>
                        <span className='h-1 overflow-hidden rounded-full bg-ui-raised'>
                            <span className={'block h-full rounded-full '+(i===0?'bg-ui-success/80':'bg-ui-muted/35')} style={{width:r.durationMs!*100/max+'%'}}/>
                        </span>
                        <span className={'text-right tabular-nums '+(i===0?'text-ui-text':'text-ui-muted')}>{Math.round(r.durationMs!)} ms</span>
                    </li>
                })}
            </ol>
        </ReportPanel>
        {selected && <ReportPanel title='Source code' warning={findings(report,[]).join(' · ')} count={pages.length}>
            {pages.length>1 && <select className='mb-2 w-full bg-ui-panel' aria-label='Captured page' value={index} onChange={e=>setIndex(Number(e.target.value))}>{pages.map(([url],i)=><option key={url} value={i}>{url}</option>)}</select>}
            <CapturedSource html={selected[1]}/>
        </ReportPanel>}
    </>
}
