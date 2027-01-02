import {expect,test} from 'bun:test'
import {campaigns,riskChanges,type Sample} from '../src/app/sandbox/_browser/browser/report/riskHistoryData'
function row(id: number,changes: Partial<Sample>={}): Sample {
    return {id:String(id),resultId:'x',startedAt:new Date(id*1000).toISOString(),host:'example.org',
        files:[],scripts:[],redirects:[],...changes}
}
test('unchanged and absent provider results are not risk transitions',()=>{
    const runs=[row(6,{vt:'0/93'}),row(5),row(4,{vt:'2/92'}),row(3,{vt:'2/90'}),row(2,{host:'other.org',vt:'8/92'})]
    expect(riskChanges(runs).map(e=>e.notes)).toEqual([['VirusTotal flags · 2 → 0'],['VirusTotal flags · 2']])
})
test('requires the same flagged file or both script and uncommon redirect across sites',()=>{
    const artifact={scripts:['a'.repeat(64)],redirects:['track.doubleclick.net','accounts.google.com']}
    const other={...artifact,host:'other.org'}
    expect(campaigns([row(5,artifact),row(4,other)]).size).toBe(0)
    const redirects=['cross.org']
    const runs=[row(5,{...artifact,redirects}),row(4,{...other,redirects}),row(3,{...other,redirects})]
    expect([...campaigns(runs).values()][0].get('other.org')?.id).toBe('4')
    const files=['c'.repeat(64)]
    expect(campaigns([row(3,{files}),row(2,{host:'x.example.org',files})]).size).toBe(0)
    expect(campaigns([row(3,{files}),row(2,{...other,files})]).size).toBe(1)
})
