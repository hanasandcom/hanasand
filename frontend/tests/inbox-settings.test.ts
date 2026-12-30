import { expect, test } from 'bun:test'
import { notices } from '../src/app/dashboard/notifications/feed'
import { decodeSettings, matches } from '../src/app/dashboard/notifications/settings'

test('malformed preferences restore all notifications',()=>{
    expect(decodeSettings('{')).toEqual({priority:'Any',muted:[]})
    expect(decodeSettings('{"priority":"Unknown","muted":["Cases"]}')).toEqual({priority:'Any',muted:[]})
})

test('priority and source filters intersect without mutating receipts',()=>{
    const items = notices([{id:'1',title:'Case',status:'open',severity:'critical'}],[],[
        {key:'compute',used:90,limit:100,resetsAt:'2026-10-31'},
        {key:'seats',used:10,limit:10,resetsAt:'2026-10-31'},
    ])
    const filter = decodeSettings('{"priority":"High","muted":["Usage","unknown"]}')
    expect(items.filter(item=>matches(item,filter)).map(row=>row.title)).toEqual(['Case'])
    expect(items.filter(item=>matches(item,{priority:'Normal',muted:[]})).map(row=>row.title)).toEqual(['Compute'])
    expect(items.filter(item=>matches(item,decodeSettings(null)))).toHaveLength(3)
})

test('persisted warnings use their receipt IDs and supersede local quota guesses',()=>{
    const meters = [{key:'aiTokens',used:100,limit:100,resetsAt:'2026-12-30'}]
    expect(notices([],[],meters,[],[])).toHaveLength(0)
    const alert = {id:'billing-35',key:'monthlyNok',used:250,limit:500,threshold:50,time:'2026-12-21'}
    const result = notices([],[],meters,[],[alert,{...alert,key:'checks',id:'billing-36',used:500,time:'2026-12-22'}])
    expect(result.map(r=>r.id)).toEqual(['billing-36','billing-35'])
    expect(result[0].high).toBe(true)
    expect(result[1].detail).toContain('250 of 500 kr')
})
