import { CircleCheck, CircleAlert, CircleDashed } from 'lucide-react'
import type { BrowserReport } from './reportTypes'

export function RunStatus({run}: {run?: string}) {
    if (!run) return null
    const failed = /fail|error|timeout/i.test(run)
    const Icon = failed ? CircleAlert : /^(ended|completed|finished|success)$/i.test(run) ? CircleCheck : CircleDashed
    return <span title={'Run '+run} className={failed?'text-ui-warning':'text-ui-muted'}><Icon aria-label={'Run '+run} className='size-4'/></span>
}

export function VerdictText({text,report}: {text: string;report: BrowserReport}) {
    text = text.replace(/No security alerts were triggered during capture\. (?:The page loaded normally with connections to [^.]+\. )?No concrete threats were identified in this capture\.$/i, 'No threats were found during this run.').replace(/in this capture/gi,'during this run')
    let url: URL
    try { url = new URL(report.finalUrl || report.target || '') } catch { return text }
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) return text
    const host = url.hostname.replace(/^www\./i,'')
    const slug = host.split('.')[0]
    const brand = report.captures?.filter(c=>c.kind!=='tool').flatMap(c=>c.title?.split(/\s+[-–—|:]\s+|:\s+/) || [])
        .find(part=>part.trim().toLowerCase()===slug)?.trim()
    const name = brand || (host.split('.').length===2 && slug.length<=3 ? slug.toUpperCase() : host)
    const first = text.match(/^(?:https?:\/\/)?(?:www\.)?([^\s,]+?)\/?(?=\s|,|$)/i)?.[1]
    if (!first || ![host,name.toLowerCase()].includes(first.toLowerCase())) return text
    return <span><a href={url.href} title={url.href} target='_blank' rel='noopener noreferrer' className='font-semibold underline decoration-ui-muted/50 underline-offset-4 hover:decoration-current'>{name}</a>{text.slice(text.search(/[\s,]|$/))}</span>
}

export function consoleLines(report: BrowserReport) {
    const saved=report.consoleEvents?.filter(line=>line.trim())
    if(saved?.length) return saved
    return (report.evidenceEvents || []).flatMap(event=>{
        if(event?.type!=='console' && event?.type!=='pageerror') return []
        const line=event.text || event.message
        if(typeof line!=='string'|| !line.trim()) return []
        return ['['+(event.level || (event.type==='pageerror'?'error':'log'))+'] '+(event.source==='provider'?'Provider · ':'')+line]
    })
}

export function extraNarrative(text?: string,verdict?: string){
    let body=text?.trim().replace(/in this capture/gi,'during this run')||''
    if(!verdict)return body
    body=body.replace(/^Loaded https?:\/\/\S+ and captured \d+ screenshots?\.\s*/i,'')
    if(/^No signs of suspicious activity\.?$/i.test(verdict)){
        body=body.replace(/No signs of suspicious activity (?:was|were) observed\./i,'').trim()
    }
    return body===verdict?'':body
}
