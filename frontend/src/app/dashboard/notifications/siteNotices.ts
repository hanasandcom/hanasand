import type {AgentAutomation} from '@/utils/automations/client'
import type {Notice} from './feed'
import {reportDomain} from '@/components/ti/investigation'

export function siteNotices(jobs: AgentAutomation[]){
    const groups=new Map<string,AgentAutomation[]>()
    for(const job of jobs){
        if(job.monitoringType!=='browser'||job.status!=='active'||!job.targetUrl)continue
        const host=reportDomain(job.targetUrl)
        if(!host||!(job.consecutiveFailures>0||job.lastStatus==='failed'||job.history?.[0]?.warning))continue
        const key=JSON.stringify([job.organizationId,host])
        const group=groups.get(key)||[]
        group.push(job)
        groups.set(key,group)
    }
    const notices: Notice[]=[]
    for(const group of groups.values()){
        group.sort((a,b)=>(b.lastCompletedAt||'').localeCompare(a.lastCompletedAt||''))
        const latest=group[0]
        const host=reportDomain(latest.targetUrl!)
        const details=new Set<string>()
        let high=false
        for(const job of group){
            if(job.lastStatus==='failed'||job.consecutiveFailures>0){
                details.add('Check failed')
                high=true
                continue
            }
            const text=job.lastResult||''
            const delta=text.match(/Visual change · ([\d.]+%)/)?.[1]
            const vt=text.match(/VirusTotal (\d+\/\d+|unavailable)/)?.[1]
            const uq=text.match(/urlquery (\d+|unavailable)/)?.[1]
            if(delta&&parseFloat(delta)>=3)details.add(delta+' visual change')
            if(text.includes('Destination changed'))details.add('Redirect changed')
            if(text.includes('New flagged download')){details.add('Flagged download');high=true}
            if(vt&&!vt.startsWith('0/'))details.add('VirusTotal '+vt)
            if(uq&&uq!=='0')details.add('urlquery '+uq)
        }
        notices.push({kind:'Monitoring',id:'watch-'+group.map(j=>j.id+'-'+j.lastCompletedAt).sort().join('.'),
            high,title:host,time:latest.lastCompletedAt||undefined,detail:[...details].join(' · ')||'Check warning',
            href:high&&details.size===1&&details.has('Check failed')?'/automation/health?monitor='+encodeURIComponent(latest.id):
                '/sandbox/site/'+encodeURIComponent(host)+'?compare=1'})
    }
    return {notices,grouped:new Set([...groups.values()].flat())}
}
