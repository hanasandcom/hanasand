import Link from 'next/link'
import type {domainSnapshot} from './domainObservations'
import type {signals} from './infrastructureSignals'
import {useState} from 'react'
import {ChevronRight,Filter,ShieldAlert,Network} from 'lucide-react'
import {ProfileLink} from '@/components/ti/ProfileLink'
import {investigationDomain} from '@/components/ti/investigation'
import {serviceForHost} from './connectionData'
import type {relationships} from './infrastructureSignals'

type Edge=ReturnType<typeof relationships>[number]
export function EvidenceGraph({links,history,snapshots}: {links: Edge[];history: ReturnType<typeof signals>[];snapshots: ReturnType<typeof domainSnapshot>[]}){
    const [filter,setFilter]=useState('')
    if(!links.length)return null
    const visible=links.filter(g=>!filter||g.kind===filter)
    return <section className='text-xs text-ui-muted' aria-label='Infrastructure evidence graph'>
        <div className='flex items-center gap-2 py-2'>
            <Network size={15}/><span className='mr-auto text-ui-text'>{visible.length} connections</span>
            <Filter size={12}/><select aria-label='Filter connections' className='max-w-40 rounded-md bg-ui-panel p-1.5' value={filter} onChange={e=>setFilter(e.target.value)}>
                <option value=''>All evidence</option>
                {[...new Set(links.map(g=>g.kind))].map(k=><option key={k}>{k}</option>)}
            </select>
        </div>
        <ul className='ml-1 max-h-96 overflow-auto overscroll-contain border-l border-ui-border [scrollbar-width:none]'>
            {visible.map(g=>{
                const hosts=[...g.hosts]
                const shared=['Nameserver','Mail provider'].includes(g.kind)||
                    g.kind!=='Address history'&&hosts.some(host=>serviceForHost(host))
                const note=g.kind==='Registrant'?'Matching registrant name':
                    g.flagged?'Flagged download':g.kind==='Download'?'Identical file':
                        g.kind==='Address history'?'Observed addresses':shared?'Shared service':'Possible overlap'
                return <li className='relative pl-4 before:absolute before:left-0 before:top-5 before:w-4 before:border-t before:border-ui-border' key={g.kind+g.value}>
                    <details className='group/edge' open={g.flagged||undefined}>
                        <summary className='flex cursor-pointer list-none items-center gap-2 rounded-lg p-2 hover:bg-ui-raised'>
                            {g.flagged?<ShieldAlert size={15} className='shrink-0 text-ui-warning'/>:<ChevronRight size={14} className='shrink-0 group-open/edge:rotate-90'/>}
                            <span className='min-w-0 flex-1'>
                                <span className='block text-ui-text'>{note}</span>
                                <span className='block truncate'>{g.kind} · {g.value}</span>
                            </span>{hosts.length}
                        </summary>
                        <div className='ml-4 grid gap-2 border-l border-ui-border py-2 pl-4 [overflow-wrap:anywhere]'>
                            <code className='select-text'>{[g.value,...g.networks].join(' · ')}</code>
                            {hosts.map(h=><div key={h} className='relative flex flex-wrap items-center gap-2 before:absolute before:-left-4 before:w-3 before:border-t before:border-ui-border'>
                                <span className='text-sm text-ui-text'>{investigationDomain(h)?<ProfileLink value={h}/>:h}</span>
                                {serviceForHost(h)}
                                {history.map((batch,i)=>{
                                    const run=snapshots[i]
                                    if(!run?.href||!batch.some(s=>g.kind==='Address history'
                                        ?s.kind==='IP' && s.host===g.value && s.value===h
                                        :s.kind===g.kind && s.value===g.value && s.host===h))return null
                                    return <Link key={run.href} href={run.href} prefetch={false} className='underline underline-offset-2'>{Number.isFinite(run.at)?new Date(run.at).toLocaleString():'Saved run'}</Link>
                                })}
                            </div>)}
                        </div>
                    </details>
                </li>
            })}
        </ul>
    </section>
}
