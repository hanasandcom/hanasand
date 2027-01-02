'use client'
import {useEffect,useState} from 'react'
import Link from 'next/link'
import {Check,X} from 'lucide-react'
import {findReports,hrefFor,type Hit} from '../reportSearch'

export type Reference=Pick<Hit,'id'|'resultId'|'host'|'startedAt'>
const label=(r: Reference)=>r.host+' · '+new Date(r.startedAt).toLocaleString()

export function ReportReferences({reports}: {reports?: Reference[]}){
    if(!reports?.length)return null
    return <div className='mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ui-muted' aria-label='Saved reports'>
        {reports.map((report,index)=><Link key={report.id} prefetch={false}
            className='py-1 underline underline-offset-2 hover:text-ui-text [overflow-wrap:anywhere]'
            href={hrefFor({...report,category:'Report'})}>[{index+1}] {label(report)}</Link>)}
    </div>
}

type Props={current: string;open: boolean;selected: Reference[];select: (next: Reference[]) => void;busy: boolean}

export function ReportPicker({current,open,selected,select,busy}: Props){
    const [term,setTerm]=useState('')
    const [rows,setRows]=useState<Hit[]>([])
    const [offset,setOffset]=useState(0)
    const [next,setNext]=useState<number|null>(null)
    const [status,setStatus]=useState('')
    useEffect(()=>{
        if(!open||term.trim().length<2)return
        const controller=new AbortController()
        const {signal}=controller
        const timer=setTimeout(async()=>{
            try{
                const result=await findReports({term:term.trim(),offset},signal)
                if(signal.aborted)return
                const hits=result.runs.filter(r=>r.id!==current&&!r.host.endsWith('.onion'))
                setRows(hits)
                setNext(result.nextOffset)
                setStatus(hits.length?'':'No other reports')
            }catch{if(!signal.aborted)setStatus('Search unavailable')}
        },200)
        return ()=>{clearTimeout(timer);controller.abort()}
    },[term,current,open,offset])
    function reset(value: string,page=0){
        setTerm(value)
        setOffset(page)
        setRows([])
        setNext(null)
        setStatus(value.trim().length>=2?'Searching…':'')
    }
    function toggle(r: Reference){
        select(selected.some(s=>s.id===r.id)?selected.filter(s=>s.id!==r.id):[...selected,r])
    }
    return <>
        {open&&<div className='mb-2 rounded-xl bg-ui-raised p-2 text-xs'>
            <input autoFocus placeholder='Find a saved report by domain or title' maxLength={160} value={term}
                aria-label='Find saved reports' className='w-full bg-transparent p-2' onChange={e=>reset(e.target.value)}/>
            <div role='status' className='text-ui-muted'>{status}</div>
            <div className='max-h-40 overflow-auto'>
                {rows.map(r=>{
                    const active=selected.some(s=>s.id===r.id)
                    return <button type='button' key={r.id} aria-pressed={active} disabled={busy||!active&&selected.length>=3}
                        onClick={()=>toggle(r)} className='flex w-full items-center justify-between gap-2 rounded-lg p-2 text-left hover:bg-ui-panel disabled:opacity-50'>
                        {label(r)}{active&&<Check size={14}/>}
                    </button>
                })}
            </div>
            <div className='flex justify-between px-2 text-ui-muted'>
                <span>{selected.length}/3</span>
                {offset>0&&<button type='button' onClick={()=>reset(term,Math.max(0,offset-20))}>Previous</button>}
                {next!==null&&<button type='button' onClick={()=>reset(term,next)}>Next</button>}
            </div>
        </div>}
        {selected.length>0&&<div className='mb-2 flex flex-wrap gap-2 text-xs'>
            {selected.map(r=><button key={r.id} type='button' disabled={busy} aria-label={'Remove '+label(r)}
                className='flex max-w-full items-center gap-1 rounded-xl bg-ui-raised px-2 py-1 text-left' onClick={()=>toggle(r)}>
                {label(r)}<X className='size-3 shrink-0'/>
            </button>)}
        </div>}
    </>
}
