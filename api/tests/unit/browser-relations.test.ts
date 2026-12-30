import {test,expect} from 'bun:test'
import {compareRelations,observedRelations} from '../../src/utils/browserRelations.ts'
import {browserWarningCause} from '../../src/utils/monitoringCause.ts'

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
