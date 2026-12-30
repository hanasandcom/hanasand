import {useState} from 'react'
import {ArrowUpRight,Globe,KeyRound,Server} from 'lucide-react'
import type {SiteEvent} from './reportTypes'

const labels={A:'IPv4',AAAA:'IPv6',NS:'Nameservers','Archived NS':'Archived nameservers',MX:'Mail routing',
    Certificate:'Certificate',Homepage:'Archived homepage'}
function group(item: SiteEvent){
    return item.kind==='Certificate'?'TLS':item.kind==='Homepage'?'Website':'DNS'
}
export function SiteTimeline({events}: {events: SiteEvent[]}){
    const [filter,setFilter]=useState('All')
    const [expanded,setExpanded]=useState(false)
    if(!Array.isArray(events))return null
    const items=events.filter(e=>e&&Object.hasOwn(labels,e.kind)&&typeof e.value==='string'&&Number.isFinite(Date.parse(e.date)))
        .sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))
    if(!items.length)return null
    const visible=items.filter(e=>filter==='All'||group(e)===filter)
    return <section className='my-4 border-y border-ui-border py-3' aria-label='Site changes'>
        <div className='mb-3 flex flex-wrap gap-1'>
            {['All',...new Set(items.map(group))].map(name=><button type='button' key={name}
                aria-pressed={filter===name} onClick={()=>{setFilter(name);setExpanded(false)}}
                className='rounded-md px-2.5 py-1.5 aria-pressed:bg-ui-raised aria-pressed:text-ui-text'>{name}</button>)}
        </div>
        <ol className='grid gap-3'>
            {visible.slice(0,expanded?visible.length:5).map((e,i)=>{
                const prior=visible.slice(i+1).find(item=>item.kind===e.kind)
                const Icon=e.kind==='Certificate'?KeyRound:e.kind==='Homepage'?Globe:Server
                const change=prior&&prior.value!==e.value?
                    (e.kind==='Certificate'?'Different issuer':e.kind==='Homepage'?'Title changed':'Changed'):''
                const url=typeof e.url==='string'&&/^https:\/\/(web\.archive\.org|api\.certspotter\.com)\//.test(e.url)?e.url:null
                return <li key={e.kind+e.date+i} className='flex items-start gap-2'>
                    <Icon size={14} className='mt-0.5 shrink-0'/>
                    <div className='min-w-0 flex-1 [overflow-wrap:anywhere]'>
                        <div className='flex flex-wrap gap-x-2'>
                            <span>{labels[e.kind]}</span>
                            {change && <span>{change}</span>}
                            <time className='ml-auto tabular-nums' dateTime={e.date}>{e.date.slice(0,10)}</time>
                        </div>
                        <div className='mt-0.5 text-ui-text'>{e.value==='0 .'?'No incoming mail':e.value}</div>
                        {e.expiry && <span>Valid until {e.expiry.slice(0,10)}</span>}
                    </div>
                    {url&&<a href={url} target='_blank' rel='noopener noreferrer'
                        className='rounded p-1 hover:bg-ui-raised'
                        aria-label={'Open '+labels[e.kind]+' source'}><ArrowUpRight size={14}/></a>}
                </li>
            })}
        </ol>
        {visible.length>5 && <button type='button' aria-expanded={expanded} className='mt-3 hover:text-ui-text'
            onClick={()=>setExpanded(!expanded)}>{expanded?'Show less':`Show ${visible.length-5} more`}</button>}
    </section>
}
