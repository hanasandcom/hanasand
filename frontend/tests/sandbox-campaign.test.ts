import {expect,test} from 'bun:test'
import {footprint,matches} from '../src/app/sandbox/_browser/browser/report/campaign'
function site(host: string,via='redirect.example',login=false){
    return footprint({target:'https://'+host,captures:login?[{evidence:{sourceCode:'<input type="password"> '}}]:[],
        analystReport:{scriptArtifacts:[{sha256:'a'.repeat(64)}],networkEvidence:{
            redirectChain:['https://'+via+'/private?token=x'],recentRequests:[{url:'https://assets.example/path'}]}}})
}
test('requires both signals and hides paths',()=>{
    expect(matches(site('a.org'),site('b.org')).length).toBe(2)
    expect(matches(site('a.org'),site('b.org')).join()).not.toContain('token')
    expect(matches(site('a.org'),site('b.org','else.net'))).toEqual([])
    expect(matches(site('a.org','cdn.jsdelivr.net'),site('b.org','cdn.jsdelivr.net'))).toEqual([])
})
test('brand token requires password field and different site',()=>{
    const ref=site('example.org','else.net')
    expect(matches(site('example-login.net'),ref)).toEqual([])
    expect(matches(site('example-login.net',undefined,true),ref)[0]).toContain('impersonation')
    expect(matches(site('login.example.org',undefined,true),ref)).toEqual([])
})
test('contact matches exact hostname',()=>{
    expect(matches(site('a.org'),site('assets.example','else.net'))).toEqual(['Contacted during this run'])
})
test('preserves real zero counts and omits failed checks',()=>{
    expect(footprint({analystReport:{providerReports:[
        {tool:'VT',vendorFlagged:0},{tool:'urlquery',status:'failed',alertCount:0}
    ]}}).providers).toEqual([{name:'VT',count:0}])
})
test('links flagged file hashes across sites',()=>{
    function run(host: string){
        return footprint({target:'https://'+host,analystReport:{networkEvidence:{
            downloads:[{url:'https://'+host+'/download',sha256:'b'.repeat(64),virusTotal:{flagged:2}}]
        }}})
    }
    expect(matches(run('one.org'),run('two.net'))[0]).toContain('Same flagged file')
})
