import {expect,test} from 'bun:test'
import {renderToStaticMarkup} from 'react-dom/server'
import {CompanyContext} from '../src/components/ti/CompanyContext'
import {companyRows} from '../src/components/ti/relationships'
import {describesImpersonation,exposureCase,exposureDraft} from '../src/components/ti/exposure'
import type {TiSearchResponse} from '../src/utils/ti/search/response'

const item={victimName:'Acme',sourceIds:['a'],title:'Phishing kit impersonating Acme.',countries:['Norway']}
const result={query:'Acme',mode:'scraper',sources:[{id:'a',name:'Daily',reportDate:'2026-06-10'}],recentActivity:[
    {...item,reviewState:'rejected'}, {...item,sourceIds:['missing']}, {...item,contradictingSourceIds:['b']},
    {...item,title:'Different report',date:'2024-04-07'},item,{...item,victimName:'Other'}
]} as unknown as TiSearchResponse

test('dated direct evidence comes first and regional reports never imply impersonation',()=>{
    const rows=companyRows(result)
    expect(rows.map(row=>[row.date,row.exposure])).toEqual([
        ['2026-06-10','impersonation'],['2024-04-07','report'],['',undefined],
    ])
    expect(rows[2].label).toBe('Regional activity · Norway')
})

test('matching requires a direct reference to the company',()=>{
    for(const title of ['No impersonation of Acme','Phishing kit','Spoofing Acme.com','Impersonating Acme-bank','Fake AcmeCo']){
        expect(describesImpersonation('Acme',title)).toBe(false)
    }
    expect(describesImpersonation('A & B','Email','Scammers posing as A & B')).toBe(true)
    expect(describesImpersonation('a.b','spoofing axb')).toBe(false)
})

test('claim evidence links to the actor and a reviewable case draft without private data',()=>{
    const claim={id:'private-id',actor:'Operator',company:'Acme',claimTime:'2025-01-01',status:'claimed',claimedData:'secret',claimedDataSize:''}
    const html=renderToStaticMarkup(<CompanyContext result={result} claims={[claim]}/>)
    expect(html).toContain('/ti/Operator')
    expect(html).toContain('/activity?company=Acme&amp;actor=Operator')
    expect(html).toContain('observed=2025-01-01')
    expect(html).toContain('/watchlists?term=Operator')
    expect(html).not.toMatch(/private-id|secret/)
})

test('the destination validates the fields independently before building a note',()=>{
    const link=exposureCase('A & B','claim','Actor','2026-01-01')
    const params=new URL(link,'https://example.org').searchParams
    expect(exposureDraft(params)?.summary).toBe('A & B · Unverified claim by Actor · 2026-01-01\n/activity?company=A+%26+B&actor=Actor')
    params.set('observed','2026-02-31')
    expect(exposureDraft(params)?.summary).not.toContain('2026')
    params.set('claimant','https://private/?token=secret')
    expect(exposureDraft(params)).toBeUndefined()
    params.set('exposure','impersonation')
    expect(exposureDraft(params)?.summary).toBe('A & B · Possible impersonation\n/ti/A%20%26%20B')
    params.set('alert','other')
    expect(exposureDraft(params)).toBeUndefined()
    expect(exposureCase('https://private/','report')).toBe('')
})
