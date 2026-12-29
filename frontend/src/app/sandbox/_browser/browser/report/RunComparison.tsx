import {useEffect,useState} from 'react'
import {GitCompare} from 'lucide-react'
import type {BrowserReport} from './reportTypes'
import {runDelta} from './runDelta'

export function RunComparison({report,endpoint}: {report: BrowserReport;endpoint: string}){
    const [open,setOpen]=useState(false)
    const [lines,setLines]=useState<string[]>()
    const runs=report.runs||[]
    const index=runs.findIndex(r=>r.id===report.runId)
    const previous=index>=0?runs.slice(index+1).find(r=>r.status!=='running'):undefined
    const id=previous?.id
    useEffect(()=>{
        if(!open||!id)return
        const url=new URL(endpoint,window.location.href)
        url.searchParams.set('run',id)
        const controller=new AbortController()
        fetch(url,{credentials:'include',signal:controller.signal,cache:'no-store'}).then(async response=>{
            if(!response.ok)throw Error()
            const data=await response.json()
            if(data.runId!==id)throw Error()
            if(!controller.signal.aborted)setLines(runDelta(data,report))
        }).catch(()=>{if(!controller.signal.aborted)setLines(['Could not compare runs. Reopen to retry.'])})
        return ()=>controller.abort()
    },[open,endpoint,id,report])
    if(!previous)return null
    return <details className='mb-4 clear-both text-sm' onToggle={e=>setOpen(e.currentTarget.open)}>
        <summary className='flex cursor-pointer list-none items-center gap-2'><GitCompare className='size-4'/>Compare with previous run <span className='ml-auto text-xs text-ui-muted'>{new Date(previous.startedAt).toLocaleString()}</span></summary>
        <ul className='mt-2 max-h-60 space-y-2 overflow-auto rounded-lg bg-ui-panel p-3 text-xs [overflow-wrap:anywhere]'>
            {!lines?<li>Comparing…</li>:lines.length?lines.map(line=><li key={line}>{line}</li>):<li>No changes detected in the recorded routes, domains or certificate details.</li>}
        </ul>
    </details>
}
