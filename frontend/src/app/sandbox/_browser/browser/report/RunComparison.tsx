import {useEffect,useState} from 'react'
import {ChevronDown,GitCompare} from 'lucide-react'
import type {BrowserReport} from './reportTypes'
import {groupedDelta} from './runDelta'
import {ScreenshotComparison} from './ScreenshotComparison'

export function RunComparison({report,endpoint,expanded=false}: {expanded?: boolean;report: BrowserReport;endpoint: string}){
    const [open,setOpen]=useState(expanded)
    const [selected,setSelected]=useState('')
    const [older,setOlder]=useState<BrowserReport>()
    const [failed,setFailed]=useState(false)
    const [attempt,setAttempt]=useState(0)
    const runs=report.runs||[]
    const index=runs.findIndex(r=>r.id===report.runId)
    const choices=index<0?[]:runs.slice(index+1).filter(r=>r.status!=='running')
    const id=(choices.find(r=>r.id===selected)||choices.find(r=>r.status==='ended')||choices[0])?.id
    useEffect(()=>{
        if(!open||!id)return
        const url=new URL(endpoint,window.location.href)
        url.searchParams.set('run',id)
        const controller=new AbortController()
        fetch(url,{credentials:'include',signal:controller.signal,cache:'no-store'}).then(async response=>{
            if(!response.ok)throw Error()
            const data=await response.json()
            if(data.runId!==id)throw Error()
            if(!controller.signal.aborted)setOlder(data)
        }).catch(()=>{if(!controller.signal.aborted)setFailed(true)})
        return ()=>controller.abort()
    },[open,endpoint,id,attempt])
    if(!id)return null
    const previous=older?.runId===id?older:undefined
    const {main:lines,routine}=previous?groupedDelta(previous,report):{main:[],routine:[]}
    return <details open={open} className='group/compare mb-4 clear-both min-w-0 text-sm' onToggle={e=>{
        setOpen(e.currentTarget.open)
        if(!e.currentTarget.open){setOlder(undefined);setFailed(false)}
    }}>
        <summary className='flex cursor-pointer list-none items-center gap-2'><GitCompare className='size-4'/>Compare runs<ChevronDown className='ml-auto size-4 text-ui-muted group-open/compare:rotate-180'/></summary>
        {open && <>
            <label className='mt-3 flex flex-wrap items-center gap-2 text-xs text-ui-muted'>Earlier run
                <select className='max-w-full rounded-lg bg-ui-panel p-2 text-ui-text' value={id} onChange={e=>{setSelected(e.target.value);setFailed(false)}}>
                    {choices.map(r=><option key={r.id} value={r.id}>{new Date(r.startedAt).toLocaleString()} · {r.status}</option>)}
                </select>
            </label>
            {choices.length>1&&<input type='range' min={0} max={choices.length-1}
                className='my-3 w-full accent-current' aria-label='Compare date'
                aria-valuetext={new Date(choices.find(r=>r.id===id)!.startedAt).toLocaleString()}
                value={choices.length-1-choices.findIndex(r=>r.id===id)}
                onChange={e=>{setSelected(choices[choices.length-1-Number(e.target.value)].id);setFailed(false)}}/>}
            {failed ? <button type='button' className='mt-3 text-xs underline' onClick={()=>{setFailed(false);setAttempt(n=>n+1)}}>Could not load the earlier run. Retry</button> : !previous ? <p role='status' className='mt-3 text-xs text-ui-muted'>Loading earlier run…</p> : <>
                <ScreenshotComparison key={id} older={previous} current={report}/>
                <ul className='mt-2 max-h-60 space-y-2 overflow-auto text-xs text-ui-muted [overflow-wrap:anywhere]'>
                    {lines.length?lines.map(line=><li key={line}>{line}</li>):<li>No other changes.</li>}
                </ul>
                {!!routine.length&&<details className='my-2 text-xs text-ui-muted'>
                    <summary className='cursor-pointer'>Routine changes · {routine.length}</summary>
                    {routine.map(line=><p className='mt-2 [overflow-wrap:anywhere]' key={line}>{line}</p>)}
                </details>}
            </>}
        </>}
    </details>
}
