import {SiteTimeline} from './SiteTimeline'
import {screenshot} from './reportAssessment'
import Link from 'next/link'
import {useState} from 'react'
import {Clock3,FilePlus2,Building2,Sparkles} from 'lucide-react'
import {domainSnapshot,registrantSnapshot,historySignals} from './domainObservations'

type Snapshot=ReturnType<typeof domainSnapshot>
export function DomainHistory({current,history}: {current: Snapshot;history: Snapshot[]}){
    const [records,setRecords]=useState<NonNullable<ReturnType<typeof registrantSnapshot>>[]>([])
    const [error,setError]=useState('')
    const [expanded,setExpanded]=useState(false)
    const intel=current.intelligence
    const facts=intel?.facts.map((fact,i)=>({...fact,chosen:i===intel.chosen}))
        .filter(f=>typeof f.text==='string'&&typeof f.source==='string')
        .sort((a,b)=>Number(b.chosen)-Number(a.chosen))
    if(!current.host)return null
    const rows=[current,...history.filter(row=>row.host===current.host)].sort((a,b)=>(b.at||0)-(a.at||0))
    return <details className='my-3 text-xs text-ui-muted'>
        <summary className='flex cursor-pointer list-none items-center gap-2 py-2 text-ui-text'><Clock3 size={14}/>Domain history <span className='ml-auto'>{rows.length}</span></summary>
        {current.change && <p className='mb-3 text-ui-text [overflow-wrap:anywhere]'>{current.change}</p>}
        {historySignals(intel).map(note=><p key={note} className='mb-2'>{note}</p>)}
        {!!facts?.length && <section className='mb-4 grid gap-2 [overflow-wrap:anywhere]'>
            {facts.slice(0,expanded?facts.length:3).map((fact,i)=><div key={i} className='flex items-start gap-2'>
                {fact.chosen && <Sparkles size={14} className='mt-0.5 shrink-0' aria-label='Highlighted by Hanasand AI'/>}
                <div className='min-w-0 flex-1'>
                    <div className='text-ui-text'>{['WHOIS','RDAP registrant'].includes(fact.source)&&'Registrant · '}{fact.text}</div>
                    {fact.date && <time dateTime={fact.date}>{fact.date} · </time>}
                    {typeof fact.url==='string'&&/^https:\/\//.test(fact.url)
                        ?<a className='underline underline-offset-2' href={fact.url} target='_blank' rel='noopener noreferrer'>{fact.source}</a>
                        :fact.source}
                </div>
            </div>)}
            {facts.length>3 && <button type='button' className='w-fit py-1 hover:text-ui-text' aria-expanded={expanded}
                onClick={()=>setExpanded(!expanded)}>{expanded?'Show less':`Show ${facts.length-3} more`}</button>}
        </section>}
        {!!current.registrations.length && <section className='mb-4 grid gap-2'>
            <h4 className='flex items-center gap-2'><Building2 size={14}/>Registrant · {current.registrations[0].domain}</h4>
            {current.registrations.map((r,i)=><div key={i} className='flex flex-wrap justify-between gap-1 [overflow-wrap:anywhere]'>
                <span className={r.organization?'text-ui-text':''}>{r.organization||'Organization not disclosed'}</span>
                <time dateTime={r.observedAt}>Observed {new Date(r.observedAt).toLocaleString()}</time>
            </div>)}
        </section>}
        <SiteTimeline events={intel?.events||[]}/>
        <ol className='ml-1 grid gap-3 border-l border-ui-border pl-4 [overflow-wrap:anywhere]'>
            {rows.map((row,i)=>{
                const date=Number.isFinite(row.at)?new Date(row.at).toLocaleString():'Undated run'
                const preview=screenshot(row.image)
                return <li key={row.href||i} className='flow-root'>
                    {preview && <img src={preview} alt={row.title||row.host} loading='lazy'
                        className='float-right ml-2 aspect-video w-24 rounded-md object-cover object-top sm:w-32'/>}
                    {row.title && <p className='mb-1 text-ui-text'>{row.title}</p>}
                    {row.href?<Link prefetch={false} className='underline underline-offset-2' href={row.href}>{date}</Link>:date}
                    <div className='my-1 text-sm text-ui-text'>{row.host}{row.destination!==row.host && ' → '+row.destination}</div>
                    {row.addresses.map(a=><div key={a}>{a}</div>)}
                    {row.certificates.map(c=><div key={c}>TLS · {c}</div>)}
                </li>
            })}
        </ol>
        <label className='relative mt-3 flex w-fit items-center gap-2 rounded-md py-2 focus-within:ring-1'>
            <FilePlus2 size={14}/>Compare RDAP files locally
            <input type='file' multiple accept='.json,application/json,application/rdap+json' className='absolute inset-0 w-full cursor-pointer opacity-0' onChange={async e=>{
                const files=Array.from(e.target.files||[]).slice(0,20)
                e.target.value=''
                const parsed=await Promise.all(files.map(async file=>{
                    try{return file.size<=1000000?registrantSnapshot(await file.text(),current.host):null}catch{return null}
                }))
                setRecords(parsed.filter(r=>r!==null).sort((a,b)=>a.at-b.at))
                setError(parsed.includes(null)?'Skipped files without a matching domain, date or public registrant organization.':'')
            }}/>
        </label>
        {error && <p role='status'>{error}</p>}
        {records.length>0 && <div className='mt-1 grid gap-1'>
            <span>Reported registrant · {records[0].domain} · registry update dates</span>
            {records.map((r,i)=><p key={i}>{new Date(r.at).toLocaleDateString()} · <span className='text-ui-text'>{r.organization}</span></p>)}
        </div>}
    </details>
}
