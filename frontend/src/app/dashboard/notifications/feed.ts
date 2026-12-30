import {siteNotices} from './siteNotices'
import type { AgentAutomation } from '@/utils/automations/client'
import type { CaseRow } from '../cases/caseTypes'
import { caseDetailHref } from '../cases/caseRoutes'

export type Notice = { high: boolean, id: string, title: string,
    kind: 'Cases' | 'Monitoring' | 'Usage', detail: string, href: string, time?: string }
type Meter = { key: string, used: number | null, limit: number | null, resetsAt?: string }
const names: Record<string,string> = {
    monthlyNok:'Monthly spending limit', aiTokens:'AI tokens', browser:'Sandbox runs', checks:'Load tests', logBytes:'Log volume',
    searchesPerDay:'Intelligence searches', compute:'Compute', seats:'Team seats',
    monitoredTargets:'Scanner targets', watchTerms:'Watch terms',
}

type BillingAlert = {id: string, key: string, used: number, limit: number, threshold: number, time: string}
type Failure = Pick<AIDeployment,'id'|'serviceName'|'status'|'updatedAt'|'conversationId'>
export function notices(cases: CaseRow[], jobs: AgentAutomation[], meters: Meter[], failures: Failure[] = [], alerts?: BillingAlert[]) {
    const items: Notice[] = []
    for (const row of cases) {
        if (!row.id || /^(closed|resolved|archived|dismissed)$/i.test(row.status)) continue
        items.push({id:'case-'+row.id+'-'+row.updatedAt, kind:'Cases',
            high:[row.severity,row.priority].some(value=>/^(critical|high|urgent|p[01])$/i.test(value || '')),
            title:row.title, time:row.updatedAt || row.createdAt,
            detail:[row.severity,row.status,row.actor].filter(Boolean).join(' · '),
            href:caseDetailHref(row.id,undefined,row.organizationId)})
    }
    const watches=siteNotices(jobs)
    items.push(...watches.notices)
    for (const job of jobs) {
        if(watches.grouped.has(job))continue
        if (job.status==='archived') continue
        const problem = job.consecutiveFailures>0 || job.lastStatus==='failed' ? 'Check failed'
            : job.certificateStatus==='expiring' ? 'Certificate expiring' : job.history?.[0]?.warning ? 'Check warning' : ''
        if (!problem) continue
        items.push({id:'job-'+job.id+'-'+job.lastCompletedAt,kind:'Monitoring',high:problem==='Check failed',
            title:job.name,time:job.lastCompletedAt || undefined,
            detail:problem,href:'/automation/health?monitor='+encodeURIComponent(job.id)})
    }
    for (const d of failures) {
        items.push({id:'deploy-'+d.id+'-'+d.updatedAt,kind:'Monitoring',high:true,title:d.serviceName,time:d.updatedAt,
            detail:'Deployment '+d.status,href:'/ai/'+encodeURIComponent(d.conversationId)})
    }
    if (alerts) {
        for (const {id,key,used,limit,threshold,time} of alerts) {
            const detail = key==='monthlyNok' ? used+' of '+limit+' kr committed or pending'
                : Math.floor(used*100/limit)+'% used'
            items.push({id,kind:'Usage',high:used>=limit,time,href:'/subscription',title:names[key]||key,
                detail:detail+' · '+threshold+'% alert'})
        }
        return items.sort((a,b)=>(b.time || '').localeCompare(a.time || ''))
    }
    // Compatibility with servers before account-level alerts.
    items.sort((a,b)=>(b.time || '').localeCompare(a.time || ''))
    for (const {key,used,limit,resetsAt} of meters) {
        if (!limit || used===null || used<limit*0.8 || !resetsAt) continue
        const percent = Math.floor(used*100/limit)
        items.unshift({id:['quota',key,resetsAt,Math.floor(percent/10)].join('-'),kind:'Usage',high:percent>=100,
            title:names[key] || key,detail:percent+'% used this cycle',href:'/subscription'})
    }
    return items
}
