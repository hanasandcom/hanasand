import Link from 'next/link'
import {useState} from 'react'
import {Clock3,FilePlus2,Building2} from 'lucide-react'
import {domainSnapshot,registrantSnapshot} from './domainObservations'

type Snapshot=ReturnType<typeof domainSnapshot>
export function DomainHistory({current,history}: {current: Snapshot;history: Snapshot[]}){
    const [records,setRecords]=useState<NonNullable<ReturnType<typeof registrantSnapshot>>[]>([])
    const [error,setError]=useState('')
    if(!current.host)return null
    const rows=[current,...history.filter(row=>row.host===current.host)].sort((a,b)=>(b.at||0)-(a.at||0))
    return <details className='my-3 text-xs text-ui-muted'>
        <summary className='flex cursor-pointer list-none items-center gap-2 py-2 text-ui-text'><Clock3 size={14}/>Domain history <span className='ml-auto'>{rows.length}</span></summary>
        {!!current.registrations.length && <section className='mb-4 grid gap-2'>
            <h4 className='flex items-center gap-2'><Building2 size={14}/>Registrant · {current.registrations[0].domain}</h4>
            {current.registrations.map((r,i)=><div key={i} className='flex flex-wrap justify-between gap-1 [overflow-wrap:anywhere]'>
                <span className={r.organization?'text-ui-text':''}>{r.organization||'Organization not disclosed'}</span>
                <time dateTime={r.observedAt}>Observed {new Date(r.observedAt).toLocaleString()}</time>
            </div>)}
        </section>}
        <ol className='ml-1 grid gap-3 border-l border-ui-border pl-4 [overflow-wrap:anywhere]'>
            {rows.map((row,i)=>{
                const date=Number.isFinite(row.at)?new Date(row.at).toLocaleString():'Undated run'
                return <li key={row.href||i}>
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
