'use client'
import {createContext,useContext,useEffect,useRef,useState,type ReactNode} from 'react'
import {ArrowUp,Files,Globe,LoaderCircle,Sparkles} from 'lucide-react'
import {ReportPicker,ReportReferences,type Reference} from './ReportReferences'
import {browserApiBase} from '../browserSetup'

type Page={url: string; title: string; excerpt: string}
type Turn={reports?: Reference[];section: string;question: string;answer: string;auto: boolean;at: string;finding?: string;source?: Page;sources?: Page[]}
type Chat={compareId: string;turns: Turn[];busy: string;failed: string;ask: (section: string,question?: string,web?: boolean,reports?: Reference[]) => Promise<boolean>}
const Context=createContext<Chat|null>(null)
export function ReportChat({id,client,children}: {id: string;client?: string;children: ReactNode}){
    const url=browserApiBase+'/browser/runs/'+encodeURIComponent(id)+'/questions'+(client?'?clientId='+encodeURIComponent(client):'')
    const [compareId,setCompareId]=useState('')
    const [turns,setTurns]=useState<Turn[]|null>(null)
    const [busy,setBusy]=useState('')
    const [failed,setFailed]=useState('')
    const lock=useRef(false)
    useEffect(()=>{
        const controller=new AbortController()
        if(id) fetch(url,{credentials:'include',cache:'no-store',signal:controller.signal}).then(async r=>{
            if(!r.ok)return
            const data=await r.json()
            if(controller.signal.aborted)return
            setCompareId(data.canCompare?id:'')
            setTurns(data.turns)
        }).catch(()=>{})
        return ()=>controller.abort()
    },[id,url])
    async function ask(section: string,question?: string,web=false,reports: Reference[]=[]){
        if(lock.current)return false
        lock.current=true
        setBusy(section)
        setFailed('')
        try{
            const res=await fetch(url,{method:'POST',credentials:'include',headers:{'content-type':'application/json'},body:JSON.stringify({section,auto:!question,question,web,reportIds:reports.map(r=>r.id)}),signal:AbortSignal.timeout(65000)})
            if(!res.ok)throw Error()
            const {turn}=await res.json() as {turn: Turn}
            setTurns(old=>[...(old||[]),turn])
            return true
        }catch{
            setFailed(section)
            return false
        }finally{
            setBusy('')
            lock.current=false
        }
    }
    return <Context.Provider value={turns?{compareId,turns,busy,failed,ask}:null}>{children}</Context.Provider>
}

function Citation({page}: {page: Page}){
    let url: URL
    try{url=new URL(page.url)}catch{return null}
    if(!/^https?:$/.test(url.protocol)||url.username||url.password)return null
    return <a target='_blank' rel='noopener noreferrer' title={page.excerpt} href={url.href} className='mr-2 text-xs text-ui-muted underline underline-offset-2'>{url.hostname}</a>
}

export function SavedFindings(){
    const chat=useContext(Context)
    const notes=chat?.turns.filter(t=>t.finding)
    if(!notes?.length)return null
    return <details className='mb-4 clear-both text-sm'>
        <summary className='flex cursor-pointer list-none items-start gap-2'><Sparkles className='mt-0.5 size-4 shrink-0'/><span>{notes.at(-1)?.finding}</span><span className='ml-auto shrink-0 text-xs text-ui-muted'>AI evidence · {notes.length}</span></summary>
        {notes.map(t=><div key={t.at} className='mt-3 border-l border-ui-border pl-3'><p>{t.finding}</p>
            <span className='text-xs text-ui-muted'>{t.source?<Citation page={t.source}/>:t.section} · {new Date(t.at).toLocaleString()}</span>
            <ReportReferences reports={t.reports}/>
            {t.source && <blockquote className='mt-1 text-xs text-ui-muted'>{t.source.excerpt}</blockquote>}
        </div>)}
    </details>
}

export function AskReport({section='Report'}: {section?: string}){
    const chat=useContext(Context)
    const [open,setOpen]=useState(false)
    const [reports,setReports]=useState<Reference[]>([])
    const [web,setWeb]=useState(false)
    const [q,setQ]=useState('')
    const end=useRef<HTMLDivElement>(null)
    const root=section==='Report'
    const summary=chat?.turns.find(t=>t.auto&&t.section===section)
    const messages=chat?.turns.filter(t=>!t.auto&&(root||t.section===section))||[]
    const started=useRef(false)
    useEffect(()=>{
        if(!['Logs','Network evidence','Source code','Load times'].includes(section)||root||!chat||chat.busy||summary||started.current)return
        started.current=true
        void chat.ask(section)
    },[root,chat,summary,section])
    useEffect(()=>{if(end.current)end.current.scrollTop=end.current.scrollHeight},[messages.length])
    if(!chat)return null
    return <div className='mb-4 clear-both text-sm [overflow-wrap:anywhere]'>
        {summary && <p className='mb-3 flex items-start gap-2 leading-6'><Sparkles className='mt-1 size-4 shrink-0 text-ui-muted'/>{summary.answer}</p>}
        <div ref={end} className='max-h-72 space-y-3 overflow-y-auto'>
            {messages.map(t=><div key={t.at} className='pb-2'>
                <div className='ml-auto w-fit max-w-[85%] rounded-2xl bg-ui-raised px-3 py-2'>{t.question}</div>
                <p className='mt-2 whitespace-pre-wrap leading-6'>{t.answer}</p>
                <ReportReferences reports={t.reports}/>
                {t.sources?.map(page=><Citation key={page.url} page={page}/>)}
            </div>)}
        </div>
        {chat.failed===section && <button className='mb-2 text-xs text-ui-muted underline' onClick={()=>void chat.ask(section,q.trim()||undefined,web,reports)}>Couldn’t check this. Retry</button>}
        {chat.compareId&&<ReportPicker current={chat.compareId} open={open} selected={reports} select={setReports} busy={!!chat.busy}/>}
        <form className='flex items-center gap-2 rounded-2xl border border-ui-border bg-ui-panel p-1.5 pl-3 focus-within:border-ui-muted' onSubmit={async e=>{
            e.preventDefault()
            if(q.trim() && await chat.ask(section,q.trim(),web,reports)){setOpen(false);setQ('');setWeb(false)}
        }}>
            {chat.busy===section?<LoaderCircle aria-label='Checking' className='size-4 animate-spin'/>:<Sparkles className='size-4 text-ui-muted'/>}
            <input aria-label={'Ask AI about '+section} maxLength={800}
                className='min-w-0 flex-1 bg-transparent py-1 outline-none' readOnly={!!chat.busy}
                placeholder={root?'Ask about this or earlier runs…':'Ask about '+section.toLowerCase()+'…'}
                value={q} onChange={e=>setQ(e.target.value)}/>
            {chat.compareId&&<button type='button' title='Compare saved reports' aria-label='Compare saved reports' aria-expanded={open}
                disabled={!!chat.busy} onClick={()=>{setWeb(false);setOpen(!open)}}
                className='rounded-full p-2 text-ui-muted aria-expanded:bg-ui-raised aria-expanded:text-ui-text'><Files className='size-4'/></button>}
            <button type='button' disabled={!!reports.length||!!chat.busy} title={reports.length?'Remove saved reports to search publicly':'Search public pages'} aria-label='Search public pages' aria-pressed={web} onClick={()=>{setOpen(false);setWeb(!web)}} className='disabled:opacity-40 rounded-full p-2 text-ui-muted aria-pressed:bg-ui-raised aria-pressed:text-ui-text'><Globe className='size-4'/></button>
            <button disabled={!q.trim()||!!chat.busy} aria-label='Ask AI' className='rounded-full bg-ui-text p-2 text-ui-canvas disabled:opacity-40'><ArrowUp className='size-4'/></button>
        </form>
        {web && <p className='mt-1 text-xs text-ui-muted'>Public search uses your question and the site hostname.</p>}
    </div>
}
