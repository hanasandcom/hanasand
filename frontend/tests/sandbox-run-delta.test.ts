import {expect,test} from 'bun:test'
import {runDelta} from '../src/app/sandbox/_browser/browser/report/runDelta'
const sample=(host: string,issuer: string)=>({target:'https://test.example/',finalUrl:'https://'+host+'/?secret=123',captures:[{kind:'page',networkSummary:{recentRequests:[{url:'https://test.example/',tlsIssuer:issuer},{url:'https://'+host}]}}]})
test('compares only recorded changes without exposing query strings',()=>{
    const before=sample('old.example','CA A')
    expect(runDelta(before,before)).toEqual([])
    const lines=runDelta(before,sample('new.example','CA B'))
    expect(lines).toContain('New domain · new.example')
    expect(lines).toContain('Certificate details changed · test.example')
    expect(lines).toContain('No longer observed · old.example')
    expect(lines.join(' ')).not.toContain('secret')
    expect(runDelta(before,{}).join(' ')).toContain('missing')
})
