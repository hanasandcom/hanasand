'use client'
import {useEffect,useState} from 'react'
import {Search,X,LoaderCircle} from 'lucide-react'
import Link from 'next/link'
import {findReports,hrefFor,type Hit} from '../reportSearch'

export function EvidenceSearch({site}: {site?: string}){
    const [open,setOpen]=useState(false)
    const [value,setValue]=useState('')
    const [query,setQuery]=useState('')
    const [next,setNext]=useState<number|null>(null)
    const [offset,setOffset]=useState(0)
    const [rows,setRows]=useState<Hit[]>([])
    const [status,setStatus]=useState('')
    useEffect(()=>{
        if(!open||!query)return
        const controller=new AbortController()
        const {signal}=controller
        async function search(){
            setStatus('Searching')
            setNext(null)
            let cursor: number|null=offset
            while(cursor!==null&&!signal.aborted){
                const page=await findReports({term:query,mode:'evidence',site,offset:cursor},signal)
                if(signal.aborted)return
                cursor=page.nextOffset
                if(page.runs.length){
                    setRows(old=>[...old,...page.runs])
                    setNext(cursor)
                    break
                }
            }
            if(!signal.aborted)setStatus('')
        }
        void search().catch(()=>{if(!signal.aborted)setStatus('Search unavailable')})
        return ()=>controller.abort()
    },[query,offset,site,open])
    function reset(){
        setRows([]);setNext(null);setOffset(0);setQuery('');setStatus('')
    }
    return <div className='relative'>
        <button className='grid size-9 place-items-center rounded-lg text-ui-muted hover:bg-ui-raised' aria-label='Search evidence'
            title='Search evidence' aria-expanded={open} onClick={()=>{reset();setOpen(!open)}}>
            {open?<X size={17}/>:<Search size={17}/>}
        </button>
        {open&&<div className='absolute right-0 top-full z-40 w-[min(24rem,70vw)] rounded-xl border border-ui-border bg-ui-panel p-3'
            onKeyDown={e=>{if(e.key==='Escape')setOpen(false)}}>
            <form className='flex gap-2' onSubmit={e=>{e.preventDefault();if(query!==value.trim()){reset();setQuery(value.trim())}}}>
                <input autoFocus className='min-w-0 flex-1 bg-transparent text-sm outline-none' value={value} minLength={2} maxLength={160}
                    aria-label='Search evidence text' placeholder='HTML, logs, requests, findings…'
                    onChange={e=>{reset();setValue(e.target.value)}}/>
                <button disabled={value.trim().length<2||status==='Searching'} aria-label='Search' className='p-2'>
                    {status==='Searching'?<LoaderCircle className='animate-spin' size={16}/>:<Search size={16}/>}
                </button>
            </form>
            <div className='max-h-[50dvh] overflow-auto text-xs text-ui-muted'>
                {rows.map(r=><Link prefetch={false} key={r.id} href={hrefFor(r)} className='block rounded-lg p-2 hover:bg-ui-raised'>
                    <div className='text-sm text-ui-text [overflow-wrap:anywhere]'>{r.host}</div>
                    {r.category} · {new Date(r.startedAt).toLocaleString()}
                </Link>)}
                {next!==null&&<button className='p-2' onClick={()=>setOffset(next)}>Show more</button>}
                <span role='status'>{status||(!rows.length&&query?'No matches':'')}</span>
            </div>
        </div>}
    </div>
}
