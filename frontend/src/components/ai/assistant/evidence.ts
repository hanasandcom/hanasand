import { redact, type readScope } from './pageContext'
import type { LogSearchResult } from '@/utils/logs/search'
import type { Metrics } from '@/app/dashboard/logs/throughputMetrics'

type Scope = ReturnType<typeof readScope>

async function get<T>(url: string,signal: AbortSignal): Promise<T> {
    const response = await fetch(url,{signal,cache:'no-store'})
    if (!response.ok) throw new Error()
    return response.json()
}

export async function evidence(scope: Scope,signal: AbortSignal) {
    const {windowHours,service,severity} = scope
    const params = new URLSearchParams({hours:String(windowHours),hql:'Logs | take 100'})
    if (service) params.set('service',service)
    if (severity) params.set('severity',severity)
    const logs = get<LogSearchResult>('/api/backend/logs/search?'+params,signal).then(({rows})=>{
        const groups = new Map<string,number>()
        for (const row of rows) {
            const event = row.normalized
            const key = [row.event_timestamp.slice(0,13)+'h',event?.service,event?.severity].join(' ')
            groups.set(key,(groups.get(key)||0)+1)
        }
        return 'Logs · '+rows.length+' sampled events, latest groups by hour\n'
            + [...groups].slice(0,8).map(([key,n])=>redact(key)+' × '+n).join('\n')
    }).catch(()=>'Logs unavailable')
    const metrics = get<Metrics>('/api/backend/logs/metrics',signal).then(({current,generated_at})=>
        'Log pipeline · '+generated_at+' · '+Number(current.eps)+' events/s · '+Number(current.remaining)+' queued'
    ).catch(()=>'Log metrics unavailable')
    const deploys = get<{workspace: AIWorkspaceBundle}>('/api/ai/workspace',signal).then(({workspace})=>{
        if (workspace.authStatus!=='ready') throw new Error()
        const since = Date.now()-windowHours*3600000
        const rows = workspace.deployments.filter(d=>Date.parse(d.updatedAt)>=since && (!service || d.serviceName===service)
            && (!scope.vm || d.vmName===scope.vm))
            .sort((a,b)=>Date.parse(b.updatedAt)-Date.parse(a.updatedAt)).slice(0,5)
        return 'Recent deployment updates · '+(rows
            .map(d=>redact([d.updatedAt,d.serviceName,d.vmName,d.status].join(' '))).join('\n') || 'None found')
    }).catch(()=>'Deployments unavailable')
    const vm = scope.vm && /^[\w-][\w.-]{0,63}$/.test(scope.vm)
        ? get<VMMetrics[]>('/api/backend/vm/metrics/'+encodeURIComponent(scope.vm),signal).then(samples=>{
            const recent = samples.filter(m=>m.name===scope.vm && Date.parse(m.created_at)>Date.now()-windowHours*3600000)
                .sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at)).slice(0,4)
            return 'VM '+scope.vm+' · '+(recent.map(m=>m.created_at+' · CPU '+Number(m.cpu_usage_percent)+'% · RAM '
                +Number(m.ram_used_mb)+' / '+Number(m.ram_total_mb)+' MB').join('\n') || 'No recent readings')
        }).catch(()=>'VM metrics unavailable') : ''
    return (await Promise.all([logs,metrics,deploys,vm])).filter(Boolean).join('\n')
}
