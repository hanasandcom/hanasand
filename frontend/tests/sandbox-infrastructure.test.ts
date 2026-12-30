import {expect,test} from 'bun:test'
import {signals,relationships} from '../src/app/sandbox/_browser/browser/report/infrastructureSignals'

const hash='a'.repeat(64)
function evidence(host: string,ip: string,flagged=0){
    const url='https://'+host+'/private?secret=123'
    return signals({analystReport:{networkEvidence:{recentRequests:[{url,ip,asn:'AS123'}],downloads:[{url,sha256:hash,virusTotal:{flagged}}]}}})
}
test('links flagged downloads before weak hosting evidence and excludes URL secrets',()=>{
    const links=relationships(evidence('a.test','192.0.2.1'),[evidence('b.test','192.0.2.1',4)])
    expect(links.map(l=>l.kind)).toEqual(['Download','IP'])
    expect(links[0].flagged).toBe(true)
    expect(links[1].flagged).toBe(false)
    expect([...links[0].hosts]).toEqual(['a.test','b.test'])
    expect(JSON.stringify(links)).not.toContain('secret')
})
test('keeps address changes and excludes unrelated history and provider frames',()=>{
    const links=relationships(evidence('a.test','192.0.2.1'),[evidence('a.test','192.0.2.2'),...['x.test','y.test'].map(h=>evidence(h,'192.0.2.3').slice(0,1))])
    expect(links.map(l=>l.kind)).toEqual(['Address history'])
    expect(signals({captures:[{kind:'tool',networkSummary:{recentRequests:[{url:'https://tool.test',ip:'192.0.2.1'}]}}]})).toEqual([])
})
