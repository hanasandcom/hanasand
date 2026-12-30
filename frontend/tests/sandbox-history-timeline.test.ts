import { expect, test } from 'bun:test'
import {historyEntry,historyScores,readHistoryEntry} from '../src/app/sandbox/_browser/browser/report/investigationHistory'
import type {BrowserReport} from '../src/app/sandbox/_browser/browser/report/reportTypes'

test('compares only observed scores, never invents zeroes for missing providers',()=>{
    const older=historyEntry({analystReport:{providerReports:[{vendorFlagged:1,vendorTotal:90},{alertCount:3}]}})
    const current=historyEntry({captures:[
        {kind:'tool', toolAnalysis:{vendorFlagged:2,vendorTotal:93}},
        {kind:'tool', error:'pending', toolAnalysis:{vendorFlagged:0,vendorTotal:93}},
        {kind:'tool', toolAnalysis:{alertCount:0}},
    ]} as BrowserReport)
    expect(historyScores(current,older)).toBe('VT 2/93 (+1) · urlquery 0 (−3)')
    expect(current.warning).toBe(true)
    expect(historyScores(current,historyEntry({}))).toBe('VT 2/93 · urlquery 0')
    expect(historyScores(historyEntry({}),current)).toBe('')
})

test('shows saved evidence and the last usable site preview only',()=>{
    const entry=historyEntry({assessment:'No threats in this capture.',captures:[
        {kind:'page',image:'/9j/image'},
        {kind:'page',image:'/9j/blank',frameQuality:{looksBlank:true}},
        {kind:'tool',image:'/9j/provider'},
    ]},[{finding:'First'},{finding:'Second'}])
    expect(entry.preview).toBe('data:image/jpeg;base64,/9j/image')
    expect(entry.finding).toBe('Second')
    expect(entry.notes).toBe(2)
    expect(entry.assessment).toBe('No threats during this run.')
    expect(entry.warning).toBe(false)
})

test('rejects a fallback to a different run before fetching notes',async()=>{
    const calls: string[]=[]
    const request=(async(url: URL)=>{
        calls.push(url.href)
        return Response.json({runId:'latest'})
    }) as unknown as typeof fetch
    await expect(readHistoryEntry('https://example.org/api/browser/results/site?clientId=abc','missing',{},new AbortController().signal,request)).rejects.toThrow()
    expect(calls).toEqual(['https://example.org/api/browser/results/site?clientId=abc&run=missing'])
})

test('uses existing credentials and saved notes without generating an assessment',async()=>{
    const calls: string[]=[]
    const request=(async(url: URL,init: RequestInit)=>{
        expect(init.credentials).toBe('include')
        expect(init.method||'GET').toBe('GET')
        calls.push(url.href)
        return Response.json({turns:[{finding:'Saved'}]})
    }) as unknown as typeof fetch
    const result=await readHistoryEntry('https://example.org/api/browser/results/site?clientId=abc&run=1','1',{runId:'1'},new AbortController().signal,request)
    expect(calls).toEqual(['https://example.org/api/browser/runs/1/questions?clientId=abc'])
    expect(result.finding).toBe('Saved')
})
