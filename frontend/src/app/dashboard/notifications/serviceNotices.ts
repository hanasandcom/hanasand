import type { Notice } from './feed'
import type { ConsoleData } from '../activity/serviceData'

export function serviceNotices({policies, releases, previews}: ConsoleData) {
    const items: Notice[] = []
    const add = (key: string, title: string, detail: string, at?: string | null, href='/automation') => {
        items.push({id:'ops-'+key, kind:'Monitoring', high:true, title, detail, href, time:at || undefined})
    }
    for (const row of policies?.recovery || []) {
        if (/unverified|exhausted|paused|review|unavailable/i.test(row.outcome)) {
            add(row.deployment+'-'+row.outcome+'-'+row.restarts, row.vm, row.outcome, row.last_check,
                '/agent-activity?service='+encodeURIComponent(row.deployment))
        }
    }
    for (const row of [...(policies?.backup || []), ...(policies?.scaling || [])]) {
        if (/failed|paused|unavailable|incomplete/i.test(row.note)) {
            add(row.name+'-'+row.checked_at, row.name, row.note, row.checked_at, '/vms/'+encodeURIComponent(row.name))
        }
    }
    for (const row of previews?.previews || []) {
        if (['failed','paused','unavailable'].includes(row.state)) {
            add(row.id+'-'+row.state,row.vm,'Git preview '+row.state,row.checked_at,'/deployments')
        }
    }
    for (const row of releases?.watches || []) {
        if (row.pending) add(row.id+'-'+row.pending,row.vm,'Review '+row.repo+' · '+row.pending.slice(0,10),
            null,'/deployments#release-controls')
    }
    for (const row of releases?.rollbacks || []) {
        if (['unverified','invalidated','consumed'].includes(row.state)) {
            add(row.id+'-'+row.state,row.vm,'Automatic rollback '+row.state,row.updated_at,'/deployments#release-controls')
        }
    }
    return items
}
