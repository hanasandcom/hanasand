import {expect,test} from 'bun:test'
import {profilePath,actorRows,companyRows,claimMatches} from '../src/components/ti/relationships'
import {parseFeed} from '../src/app/api/ti/domain-matches/feed'
import {POST} from '../src/app/api/ti/domain-matches/route'
import {connectionGroups} from '../src/app/sandbox/_browser/browser/report/connectionData'
import {historyEntry} from '../src/app/sandbox/_browser/browser/report/investigationHistory'
import type {TiSearchResponse} from '../src/utils/ti/search/response'

test('profile links contain only the name, never a URL or credentials',()=>{
    expect(profilePath('A & B')).toBe('/ti/A%20%26%20B')
    expect(profilePath('https://site.test/?token=123')).toBe('')
    expect(profilePath('Unknown')).toBe('')
    expect(historyEntry({finalUrl:'https://site.test/path?q=x'}).destination).toBe('site.test')
})

test('company claims respect boundaries and withdrawals',()=>{
    const a={company:'Example',actor:'A',claimTime:'2026-10-01',id:'1',status:'claimed',claimedData:'',claimedDataSize:''}
    const items=[a,{...a,id:'2'},{...a,company:'Example Ltd'},{...a,actor:'B',status:'withdrawn'}]
    expect(claimMatches(items,'example','company')).toEqual([a])
    expect(claimMatches(items,'a','actor')).toHaveLength(2)
})

test('unverified location, unrelated techniques and ambiguous actors stay out',()=>{
    const result={queryKind:'actor',mode:'scraper',actorIntelligence:{firstSeen:'2020-01-01',lastSeen:'2024-05-06',geographies:['X'],attribution:'Unknown',infrastructure:['https://cdn.test/private']},
        aliases:[],sources:[{id:'1',name:'Report'}],recentActivity:[],ttps:[{name:'One',attackId:'T1234',sourceIds:['1']},{name:'Two',sourceIds:['2']}]} as unknown as TiSearchResponse
    expect(actorRows(result).map(row=>row.value)).toEqual(['2020-01-01 – 2024-05-06','One','cdn.test'])
    expect(actorRows({...result,actorIdentity:{ambiguous:true,candidates:[],catalogMatched:true,activityEvidenceAvailable:true}})).toEqual([])
})

test('CDNs and ad services keep failed requests and tenant boundaries',()=>{
    const groups=connectionGroups('https://a.cloudfront.net',[{url:'https://b.cloudfront.net/',status:403},{url:'https://a.pubmatic.com/'},{url:'https://pubmatic.com.other.test'}],[])
    expect(groups[0]).toMatchObject({service:'CDN',external:true,failed:1})
    expect(groups.filter(g=>g.service==='Advertising')).toHaveLength(1)
})

test('dated feed rejects stale or unsupported rules and matches exact hosts',()=>{
    const body='! Last modified: 01 Jan 2026 00:00 UTC\n||one.test^\n||two.test/path^'
    const now=Date.parse('2026-01-01T02:00:00Z')
    expect([...parseFeed(body,now).hosts]).toEqual(['one.test'])
    expect(()=>parseFeed(body,now+8*3600000)).toThrow()
    expect(()=>parseFeed(body+'\n@@||one.test^',now)).toThrow()
})

test('reject private names and arbitrary URLs before looking up a feed',async()=>{
    for(const host of ['secret.internal','https://example.org/path','user@example.org','127.0.0.1']){
        const request=new Request('https://app.test',{method:'POST',body:JSON.stringify([host]),headers:{'Content-Type':'application/json'}})
        expect((await POST(request)).status).toBe(400)
    }
})

test('sector evidence is distinct from an exact name and conflicting evidence is excluded',()=>{
    const row={sourceIds:['s'],affectedSectors:['Media'],title:'Disclosure',victimName:'A'}
    const data={query:'A',mode:'scraper',sources:[{id:'s',name:'Publisher'}],recentActivity:[row,{...row,victimName:'B'},{...row,contradictingSourceIds:['s2']}]} as unknown as TiSearchResponse
    expect(companyRows(data).map(r=>r.label)).toEqual(['Name match','Sector activity · Media'])
    expect(companyRows({...data,query:'C'})).toEqual([])
})
