import {useState} from 'react'
import {Building2,Globe,KeyRound,Newspaper} from 'lucide-react'
import Link from 'next/link'
import {ProfileLink} from '@/components/ti/ProfileLink'
import {investigationDomain} from '@/components/ti/investigation'
import {sitePath} from '../reportSearch'
import type {relationships,signals} from './infrastructureSignals'
import type {mentions} from './reportLinks'

type Edges=ReturnType<typeof relationships>
type Props={domain: string;edges: Edges;observations: ReturnType<typeof signals>;reports: ReturnType<typeof mentions>}
export function InvestigationMap({domain,edges,observations,reports}: Props){
    const groups=[
        {title:'Domains',icon:Globe,values:edges.flatMap(e=>[...e.hosts]).filter(h=>h!==domain&&investigationDomain(h))},
        {title:'Organizations',icon:Building2,values:[
            ...observations.filter(o=>o.kind==='Registrant').map(o=>o.value),...reports.flatMap(r=>r.company?[r.company]:[]),
        ]},
        {title:'Certificates',icon:KeyRound,values:observations.filter(o=>o.kind==='Certificate fingerprint').map(o=>o.value)},
        {title:'Reports',icon:Newspaper,values:reports.map(r=>r.title)},
    ].map(group=>({...group,values:[...new Set(group.values)]})).filter(g=>g.values.length)
    const [tab,setTab]=useState('')
    const active=groups.find(g=>g.title===tab)||groups[0]
    if(!active)return null
    return <section aria-label='Investigation map' className='my-3 text-xs text-ui-muted'>
        <div className='flex items-center gap-5'>
            <div className='relative w-1/3 rounded-xl bg-ui-raised px-2 py-3 text-center text-ui-text [overflow-wrap:anywhere]'>
                {domain}<span className='absolute left-full top-1/2 w-5 border-t border-ui-border'/>
            </div>
            <div className='min-w-0 flex-1'>
                {groups.map(group=><div key={group.title} className='relative pl-4'>
                    <span className={'absolute left-0 w-4 border-l border-ui-border '+
                        (group===groups[0]?'top-1/2 ':'top-0 ')+(group===groups.at(-1)?'bottom-1/2':'bottom-0')}/>
                    <span className='absolute left-0 top-1/2 w-4 border-t border-ui-border'/>
                    <button aria-pressed={active===group} onClick={()=>setTab(group.title)}
                        className={'flex w-full items-center gap-2 rounded-lg p-2 hover:bg-ui-raised '+
                            'aria-pressed:bg-ui-panel aria-pressed:text-ui-text'}>
                        <group.icon size={14}/>{group.title}<span className='ml-auto tabular-nums'>{group.values.length}</span>
                    </button>
                </div>)}
            </div>
        </div>
        <ul className='my-3 max-h-48 overflow-auto border-l border-ui-border pl-3 [overflow-wrap:anywhere]'>
            {active.values.map(value=>{
                const report=reports.find(r=>r.title===value)
                const related=edges.filter(e=>e.hosts.has(value)||e.value===value)
                return <li className='py-1.5' key={value}>
                    {active.title==='Domains'?<Link prefetch={false} href={sitePath(value)}>{value} ↗</Link>:
                        active.title==='Certificates'?<code className='select-all'>{value}</code>:
                            active.title==='Reports'&&report?<a href={report.source.url} target='_blank' rel='noopener noreferrer'>
                                {value} ↗ · {report.source.name}
                            </a>:<ProfileLink value={value}/>}
                    {related.map(e=><div key={e.kind+e.value} className='mt-1'>
                        {e.kind} · {e.value===value?[...e.hosts].join(', '):e.value}
                    </div>)}
                </li>
            })}
        </ul>
    </section>
}
