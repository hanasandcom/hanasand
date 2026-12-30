import {test,expect} from 'bun:test'
import {timeline,changes} from '../src/app/sandbox/_browser/browser/report/historyChanges'
import {mentions,matchStrength} from '../src/app/sandbox/_browser/browser/report/reportLinks'
import {domainSnapshot} from '../src/app/sandbox/_browser/browser/report/domainObservations'
import type {TiSearchResponse} from '../src/utils/ti/search/response'

test('orders changes, skips duplicate names and same-day conflicts',()=>{
    const rows=['Old','old','New','Different','Other'].map((value,i)=>({
        value,date:'2024-01-0'+Math.min(i+1,4),kind:'Registrant' as const,
    }))
    expect(changes(rows.reverse()).map(e=>e.value)).toEqual(['old → New'])
})
test('compares earlier runs for the same host only',()=>{
    const snap=(day: number,host='example.org')=>domainSnapshot({
        target:'https://'+host,finalUrl:'https://site'+day+'.org',
    },'2024-03-0'+day)
    const rows=timeline(snap(3),[snap(4),snap(1),snap(2,'other.org')])
    expect(changes(rows).map(r=>r.value)).toEqual(['site1.org → site3.org'])
})
test('distinguishes shared hosting from a matching file',()=>{
    const row={value:'x',flagged:false,hosts:new Set(['a.pages.dev','b.pages.dev']),networks:new Set<string>()}
    expect(matchStrength({...row,kind:'IP'}).slice(0,2)).toEqual(['Shared hosting','Low'])
    expect(matchStrength({...row,kind:'Download'})[1]).toBe('Strong')
})
test('restricts mentions to sourced activity and actors in the same report',()=>{
    const item={title:'Team A mentions www.example.org',sourceIds:['a'],claimType:'campaign'}
    const result={mode:'scraper',query:'example.org',recentActivity:[item],
        sources:[{id:'a',name:'News',url:'https://news.example/',captureId:'1'}],
        actorRelationships:[{from:'Team A',to:'Team B',captureIds:['1']}],
    } as unknown as TiSearchResponse
    expect(mentions(result,'example.org')[0].actors).toEqual(['Team A'])
    for(const edit of [{reviewState:'rejected'},{title:'example.org.evil'},{sourceIds:[]},{contradictingSourceIds:['a']}]){
        expect(mentions({...result,recentActivity:[{...result.recentActivity[0],...edit}]},'example.org')).toEqual([])
    }
    expect(mentions({...result,mode:'seeded'},'example.org')).toEqual([])
})

import {snapshotsByDay} from '../src/app/sandbox/_browser/browser/report/historyChanges'
import {groupedDelta} from '../src/app/sandbox/_browser/browser/report/runDelta'

test('scrubbing never shows future records and preserves last known address',()=>{
    const frames=snapshotsByDay([
        {kind:'Registrant',date:'2024-03-03',value:'New'},
        {kind:'A',date:'2024-03-02',value:'192.0.2.1'},
        {kind:'Registrant',date:'2024-03-01',value:'Old'},
    ])
    expect(frames.map(f=>f.items.map(i=>i.value))).toEqual([['Old'],['Old','192.0.2.1'],['New','192.0.2.1']])
})
test('keeps new issuers visible and groups routine renewals and ad rotations',()=>{
    const url='https://example.org'
    const run=(tlsIssuer: string,tlsValidTo: number)=>({target:url,analystReport:{networkEvidence:{recentRequests:[
        {url,tlsIssuer,tlsValidTo,tlsSubject:'example.org'},
        {url:'https://'+tlsValidTo+'.doubleclick.net'},
    ]}}})
    expect(groupedDelta(run('A',1),run('A',2)).routine).toHaveLength(3)
    expect(groupedDelta(run('A',1),run('B',2)).main).toEqual(['Certificate details changed · example.org'])
})
