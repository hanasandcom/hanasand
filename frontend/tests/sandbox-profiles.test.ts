import {test,expect} from 'bun:test'
import {siteNotices} from '../src/app/dashboard/notifications/siteNotices'
import type {AgentAutomation} from '../src/utils/automations/client'
import {notices} from '../src/app/dashboard/notifications/feed'

function job(id: string,organizationId: string,lastResult: string){
    return {id,organizationId,monitoringType:'browser',status:'active',targetUrl:'https://example.org/',
        lastResult,history:[{warning:true}],lastCompletedAt:'2026-04-01'} as AgentAutomation
}
test('one alert per workspace and domain, keeping reputation and visual changes',()=>{
    const jobs=[job('a','one','Visual change · 8.5% of tiles · VirusTotal 0/90'),
        job('b','one','Destination changed · VirusTotal 3/90 · urlquery 0'),job('c','two','New flagged download')]
    const feed=notices([],jobs,[])
    expect(feed).toHaveLength(2)
    expect(feed.find(n=>!n.high)?.detail).toBe('8.5% visual change · Redirect changed · VirusTotal 3/90')
    expect(feed[0].href).toBe('/sandbox/site/example.org?compare=1')
    expect(siteNotices(jobs.reverse()).notices.map(n=>n.id).sort()).toEqual(feed.map(n=>n.id).sort())
})
test('failed checks link to troubleshooting even without a report',()=>{
    expect(siteNotices([{...job('a','one',''),lastStatus:'failed'}]).notices[0].href).toContain('monitor=a')
})
