import {reportUrlTimeline} from './reportData'
import type {BrowserReport} from './reportTypes'

type Step = {url: string; status?: number; at?: string; durationMs?: number; redirectedFrom?: string; title?: string}

export function navigationSteps(report: BrowserReport){
    const summary=report.analystReport?.networkEvidence
    const source=summary?.documents?.length ? summary :
        report.captures?.find(c=>c.kind!=='tool' && c.networkSummary?.documents?.length)?.networkSummary
    const steps: Step[]=[]
    if(source?.documents?.length){
        steps.push(...source.documents)
    }else{
        // Older redirectChain arrays include subresources and 304s. Only use observed page states.
        const add=(url?: string,at?: string,title?: string)=>{
            if(!url || url==='about:blank')return
            const last=steps.at(-1)
            if(last?.url===url){last.at ||= at;last.title ||= title}
            else steps.push({url,at,title})
        }
        add(report.target)
        for(const capture of reportUrlTimeline(report))add(capture.url,capture.capturedAt,capture.title)
        add(report.finalUrl || summary?.finalUrl)
    }
    return {steps,truncated:!!source?.documentsTruncated,redirects:steps.filter(s=>s.redirectedFrom).length}
}

export function address(value: string){
    try{
        const url=new URL(value)
        if(url.protocol==='http:'||url.protocol==='https:')return {host:url.host,scheme:url.protocol.slice(0,-1),path:url.pathname+url.search+url.hash}
    }catch{/* Keep unparseable addresses as inert text. */}
    return {host:value,scheme:'',path:''}
}
