import {test,expect} from 'bun:test'
import {domainSnapshot,registrantSnapshot,historySignals} from '../src/app/sandbox/_browser/browser/report/domainObservations'
import {serviceForHost} from '../src/app/sandbox/_browser/browser/report/connectionData'
import {companyContext} from '../src/components/ti/companyContextData'
import {companyRows} from '../src/components/ti/relationships'
import type {TiSearchResponse} from '../src/utils/ti/search/response'

test('isolate destination observations and exclude provider traffic',()=>{
    const row={url:'https://next.example.org/private?secret=1',ip:'192.0.2.1',tlsIssuer:'Test CA',tlsSubject:'next.example.org',tlsValidTo:1800000000}
    const value=domainSnapshot({target:'https://example.org',finalUrl:row.url,
        captures:[{kind:'tool',networkSummary:{recentRequests:[{...row,ip:'192.0.2.4'}]}}],
        analystReport:{networkEvidence:{recentRequests:[row,{...row,url:'https://third.example',ip:'192.0.2.2'}]}}})
    expect(value.addresses).toEqual(['192.0.2.1'])
    expect(value.certificates).toHaveLength(1)
    expect(JSON.stringify(value)).not.toContain('secret')
})
test('registrant history excludes contacts, privacy services and records for other domains',()=>{
    const record=(org: string)=>JSON.stringify({objectClassName:'domain',ldhName:'example.org',events:[{eventAction:'last update of RDAP database',eventDate:'2024-01-01'}],
        entities:[{roles:['registrant'],vcardArray:['vcard',[['email',{},'text','private'],['org',{},'text',org]]]}]})
    expect(registrantSnapshot(record('Example'),'www.example.org')).toEqual({organization:'Example',domain:'example.org',at:Date.parse('2024-01-01')})
    expect(registrantSnapshot(record('Privacy Proxy'),'example.org')).toBeNull()
    expect(registrantSnapshot(record('Example'),'another.org')).toBeNull()
})
test('service boundaries do not match lookalikes',()=>{
    expect(serviceForHost('foo.pages.dev')).toBe('Shared hosting')
    expect(serviceForHost('foo.pages.dev.other.org')).toBeUndefined()
    expect(serviceForHost('static.kxcdn.com')).toBe('CDN')
})
test('group claims and keep regional context separate',()=>{
    const report={victimName:'Example',sourceIds:['a'],countries:['Norway'],affectedSectors:['Press'],title:'One'}
    const result={query:'Example',mode:'scraper',sources:[{id:'a',name:'Source'}],recentActivity:[report,{...report,victimName:'Other',affectedSectors:[]}]} as unknown as TiSearchResponse
    const claim={id:'1',actor:'Actor',company:'Example',status:'claimed',claimedData:'',claimedDataSize:'',claimTime:'2024-01-02'}
    const context=companyContext(result,[claim,{...claim,id:'2',claimTime:'2024-01-01'},{...claim,company:'Other',actor:'Other actor'}])
    expect(context.actors).toHaveLength(1)
    expect(context.actors[0].first).toBe('2024-01-01')
    expect(companyRows(result)[1].label).toBe('Regional activity · Norway')
})

test('keeps distinct dated organization observations scoped to the registry domain',()=>{
    const records=['First','Second','Second',null].map((organization,i)=>({
        domain:'example.org',organization,observedAt:new Date(2025,0,i+1).toISOString()
    }))
    const report={target:'https://www.example.org',registrations:[...records,{...records[0],domain:'other.org'}]}
    expect(domainSnapshot(report).registrations.map(r=>r.organization)).toEqual([null,'Second','First'])
})

test('matches intelligence to the registered domain only',()=>{
    const domainContext={domain:'example.org',checkedAt:'2026-01-01',chosen:0,facts:[{source:'Wikidata',text:'Publisher',url:'https://www.wikidata.org/wiki/Q123'}]}
    expect(domainSnapshot({target:'https://www.example.org',domainContext}).intelligence).toEqual(domainContext)
    expect(domainSnapshot({target:'https://example.org.invalid',domainContext}).intelligence).toBeUndefined()
})

test('distinguishes a registrant name change from registrar or privacy changes',()=>{
    const target='https://example.org'
    const domain='example.org'
    const registrations=[{domain,observedAt:'2024-01-01',organization:'New'}]
    const facts=[{text:'Other',date:'2020-01-01',source:'RDAP',url:''}]
    const domainContext={domain,checkedAt:'2024-01-01',chosen:null,facts}
    expect(domainSnapshot({target,registrations,domainContext}).change).toBe('')
    facts[0].source='WHOIS'
    expect(domainSnapshot({target,registrations,domainContext}).change).toContain('Other → New')
    facts[0].date='2024-01-01'
    expect(domainSnapshot({target,registrations,domainContext}).change).toContain('Conflicting')
})

test('connects dated page changes to registrant observations without claiming a transfer',()=>{
    const facts=[{source:'WHOIS',date:'2012-01-01',text:'First',url:''},{source:'WHOIS',date:'2020-01-01',text:'Second',url:''},
        {source:'RDAP',date:'2016-01-01',text:'example.org · Registry creation date',url:''}]
    const events=['Old','New'].map((value,i)=>({kind:'Homepage' as const,value,date:(2014+i)+'-01-01'}))
    const context={domain:'example.org',facts,events,chosen:null,checkedAt:''}
    expect(historySignals(context)).toHaveLength(2)
    expect(historySignals({...context,events:[]})).toEqual([])
})
