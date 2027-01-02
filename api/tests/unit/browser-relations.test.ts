import {test,expect} from 'bun:test'
import {compareRelations,observedRelations} from '../../src/utils/browserRelations.ts'
import {browserWarningCause} from '../../src/utils/monitoringCause.ts'
import {downloadIndex} from '../../src/utils/browserReassessment.ts'
import {toAutomationRun} from '../../src/utils/automationRunArtifacts.ts'

test('scope redirects to the same target and ignore www',()=>{
    const url='https://example.org/'
    const first=compareRelations(url,observedRelations(url,null),[])
    const change=observedRelations('https://next.test/path?token=secret',null)
    expect(compareRelations(url,observedRelations('https://www.example.org/',null),[first.artifacts]).changes).toEqual([])
    expect(compareRelations('https://different.test/',change,[first.artifacts]).changes).toEqual([])
    const next=compareRelations(url,change,[first.artifacts])
    expect(next.changes).toEqual(['Destination changed example.org → next.test'])
    expect(JSON.stringify(next)).not.toContain('secret')
    expect(compareRelations(url,change,[next.artifacts,first.artifacts]).changes).toEqual([])
    expect(browserWarningCause('site · '+next.changes[0]+' · VirusTotal 0/90 · urlquery 0')).toBe('browser:redirect')
})

test('only alert on newly observed flagged files with an explicit source',()=>{
    const url='https://example.org/'
    const file={url:'https://cdn.test/token',sha256:'a'.repeat(64),virusTotal:{flagged:1}}
    const data=observedRelations(url,{downloads:[file,file,{...file,url:''},{...file,url:'https://other.test',virusTotal:{flagged:0}}]})
    const result=compareRelations(url,data,[])
    expect(result.changes).toEqual(['New flagged download from cdn.test'])
    expect(compareRelations(url,data,[result.artifacts]).changes).toEqual([])
})

test('download reassessment index excludes URLs and does not appear in run logs',()=>{
    const monitor={id:'m',owner_id:'alice',organization_id:null,monitoring_type:'browser' as const}
    const url='https://example.org/'
    const sha256='b'.repeat(64)
    const file={url:url+'private?user=alice',sha256}
    const data=observedRelations(url,{downloads:[file,file,{...file,sha256:'bad'}]})
    const index=downloadIndex(monitor,url,data.hashes)
    expect(index.text).toBe(sha256)
    expect(JSON.stringify(index)).not.toContain('private')
    expect(toAutomationRun({artifacts:[index]} as Parameters<typeof toAutomationRun>[0]).artifacts).toEqual([])
    expect(downloadIndex({...monitor,organization_id:'other'},url,[]).label).not.toBe(index.label)
})

test('first observation, repeat and later file detections have a stable incident key',()=>{
    for(const detail of ['New flagged download from host','Flagged download from host','Previously downloaded file flagged · 1234']){
        expect(browserWarningCause('site · '+detail+' · VirusTotal 0/92 · urlquery 0')).toBe('browser:download')
    }
})
