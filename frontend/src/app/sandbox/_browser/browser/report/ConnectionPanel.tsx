import {DomainMatches} from '@/components/ti/DomainMatches'
import {InvestigationLinks} from '@/components/ti/InvestigationLinks'
import {useState} from 'react'
import {Network,List,Globe2,House,ChartNoAxesCombined,Megaphone,ChevronDown,TriangleAlert} from 'lucide-react'
import {ReportPanel,NetworkCards,networkRows,type NetworkRequestRow} from './ReportComponents'
import {connectionGroups,webHost} from './connectionData'
import type {BrowserReport} from './reportTypes'

type Props={report: BrowserReport;requests: NetworkRequestRow[];resources: string[]}
type Group=ReturnType<typeof connectionGroups>[number]

function Branch({group:g}: {group: Group}){
    const [open,setOpen]=useState(false)
    const label=g.service || (g.external?'Third party':'Site')
    const Icon=g.service==='Advertising'?Megaphone:g.service?ChartNoAxesCombined:g.external?Globe2:House
    const warning=[g.failed && g.failed+' failed',g.insecure && 'Unencrypted request'].filter(Boolean).join(' · ')
    return <li className='relative min-w-0 pl-5 before:absolute before:left-0 before:top-0 before:h-full before:border-l before:border-ui-border last:before:h-3 after:absolute after:left-0 after:top-2 after:h-3 after:w-4 after:rounded-bl-lg after:border-b after:border-l after:border-ui-border'>
        <details className='group/host' onToggle={event=>setOpen(event.currentTarget.open)}>
            <summary className='flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-lg px-1 text-xs text-ui-muted hover:bg-current/5 [&::-webkit-details-marker]:hidden'>
                <span title={label}><Icon size={14} aria-label={label}/></span>
                <bdi title={g.host} className='min-w-0 flex-1 truncate text-sm text-ui-text group-open/host:whitespace-normal group-open/host:break-all'>{g.host}</bdi>
                {g.service && <span>{g.service}</span>}
                {warning && <span title={warning}><TriangleAlert size={14} aria-label={warning} className='text-ui-warning'/></span>}
                <span className='tabular-nums'>{g.rows.length||''}</span>
                <ChevronDown size={14} className='group-open/host:rotate-180'/>
            </summary>
            {open && <InvestigationLinks source='search' value={g.host}/>}
            {open && (g.rows.length?<NetworkCards requests={g.rows} urls={[]} complete={false}/>:<span className='text-xs text-ui-muted'>Request details unavailable</span>)}
        </details>
    </li>
}

function Connections({report,requests,resources}: Props){
    const [list,setList]=useState(false)
    const [external,setExternal]=useState(false)
    const evidence=report.analystReport?.networkEvidence
    const target=report.finalUrl||report.target||''
    const domains=[...(evidence?.contactedDomains||[]),...(report.captures||[]).flatMap(c=>c.kind==='tool'?[]:c.networkSummary?.domains||[])]
    const groups=connectionGroups(target,networkRows(requests,[]),domains)
    const complete=typeof evidence?.requests==='number' && evidence.requests<=new Set(requests.map(r=>r.url)).size
    const toggle='rounded-lg p-2 hover:text-ui-text aria-pressed:bg-ui-border/40 aria-pressed:text-ui-text'
    return <>
        {!!groups.length && <div className='flex items-center gap-1 text-xs text-ui-muted'>
            <Globe2 size={15}/><bdi className='mr-auto truncate pl-1 font-medium text-ui-text'>{webHost(target)||'This run'}</bdi>
            {!list && groups.some(g=>g.external) && <button type='button' className={toggle} title='Third parties only' aria-label='Third parties only' aria-pressed={external} onClick={()=>setExternal(!external)}><Globe2 size={15}/></button>}
            <button type='button' className={toggle} title='Host map' aria-label='Host map' aria-pressed={!list} onClick={()=>setList(false)}><Network size={15}/></button>
            <button type='button' className={toggle} title='Request list' aria-label='Request list' aria-pressed={list} onClick={()=>setList(true)}><List size={15}/></button>
        </div>}
        <DomainMatches hosts={[webHost(target),...groups.map(g=>g.host)]}/>
        {list||!groups.length?<NetworkCards requests={requests} urls={resources} complete={complete}/>:
            <ul className='ml-2 max-h-[26rem] overflow-y-auto overscroll-contain [scrollbar-width:none]'>
                {groups.filter(g=>!external||g.external).map(g=><Branch key={g.host} group={g}/>)}
            </ul>}
    </>
}

export function ConnectionPanel(props: Props){
    const evidence=props.report.analystReport?.networkEvidence
    const count=networkRows(props.requests,props.resources).length || connectionGroups('',[],[...(evidence?.contactedDomains||[]),...(props.report.captures||[]).flatMap(c=>c.kind==='tool'?[]:c.networkSummary?.domains||[])]).length
    return <ReportPanel title='Network evidence' lazy count={count}><Connections {...props}/></ReportPanel>
}
