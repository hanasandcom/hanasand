import {expect,test} from 'bun:test'
import {connectionGroups,fileWarning,savedDownloads} from '../src/app/sandbox/_browser/browser/report/connectionData'
import type {BrowserReport} from '../src/app/sandbox/_browser/browser/report/reportTypes'

test('distinguishes site, private tenants, known services and lookalikes',()=>{
    const hosts=connectionGroups('https://a.github.io',[
        {url:'https://cdn.a.github.io/img'},
        {url:'http://b.github.io/x',status:403},
        {url:'https://x.google-analytics.com/'},
        {url:'https://google-analytics.com.example.org'},
        {url:'data:text/plain,test'},
    ],['B.github.io','cdn.example.com','bad/path'])
    expect(hosts).toHaveLength(5)
    expect(hosts[0]).toMatchObject({host:'b.github.io',failed:1,external:true,insecure:true})
    expect(hosts.find(h=>!h.external)?.host).toBe('cdn.a.github.io')
    expect(hosts.filter(h=>h.service==='Shared hosting').map(h=>h.host)).toEqual(['b.github.io','cdn.a.github.io'])
    expect(hosts.filter(h=>h.service==='Analytics').map(h=>h.host)).toEqual(['x.google-analytics.com'])
    expect(hosts.find(h=>h.host==='google-analytics.com.example.org')?.service).toBeUndefined()
    expect(hosts.find(h=>!h.rows.length)?.host).toBe('cdn.example.com')
})

test('keeps scored files across snapshots and excludes tool traffic',()=>{
    const file={id:'1',format:'PDF',fileName:'test.jpg'}
    const scored={...file,virusTotal:{status:'known',flagged:2,total:85}}
    const captures=[[file],[scored],[{id:'2'}]].map((downloads,i)=>({kind:i===2?'tool':'page',networkSummary:{downloads}}))
    expect(savedDownloads({captures,analystReport:{networkEvidence:{downloads:[file]}}} as BrowserReport)).toEqual([scored])
    expect(fileWarning(file)).toContain('extension')
    expect(fileWarning(scored)).toContain('detections')
    expect(fileWarning({})).toBe('')
})

test('combines partial evidence without transferring a verdict across different hashes',()=>{
    const virusTotal={status:'known',flagged:1,total:90}
    const file={id:'1',sha256:'a'.repeat(64)}
    const report=(sha256?: string)=>({captures:[{networkSummary:{downloads:[file]}}],analystReport:{networkEvidence:{downloads:[{id:'1',virusTotal,sha256}]}}} as BrowserReport)
    expect(savedDownloads(report())[0]).toEqual({...file,virusTotal})
    expect(savedDownloads(report('b'.repeat(64)))[0]).toEqual(file)
})
