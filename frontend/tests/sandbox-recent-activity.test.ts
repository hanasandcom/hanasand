import {expect,test} from 'bun:test'
import {recentActivity} from '../src/app/sandbox/_browser/browser/recentActivity'
test('global activity fills only the missing recent slots',()=>{
    const sites=Array.from({length:7},(_,i)=>({host:i+'.example.org',day:'2026-01-01',total:2}))
    const now=Date.now()
    const runs=sites.map(({host})=>({target:'https://www.'+host+'/',resultId:host,startedAt:new Date(now).toISOString()}))
    expect(recentActivity([],sites,now).global).toEqual(sites.slice(0,5))
    expect(recentActivity(runs.slice(0,2),sites,now).global).toEqual(sites.slice(2,5))
    expect(recentActivity(runs,sites,now)).toEqual({personal:runs,global:[]})
    expect(recentActivity(runs,sites,now+31*86400000).global).toHaveLength(5)
})
