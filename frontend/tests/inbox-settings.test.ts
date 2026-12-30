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
