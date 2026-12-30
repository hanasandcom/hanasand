import { expect, test } from 'bun:test'
import { detectLaunch, historyStats, suggestion } from '../src/app/dashboard/applications/deliveryModel'
import { cloudflareSetup } from '../src/app/dashboard/deployments/cloudflareSetup'
import { execFileSync } from 'node:child_process'

test('conservative repository suggestions respect ambiguous declarations',()=>{
    expect(detectLaunch([{path:'Dockerfile',content:'EXPOSE 8090\nHEALTHCHECK CMD curl http://localhost:8090/ready'},
        {path:'package.json',content:'{"dependencies":{"next":"16"}}'}])).toEqual({framework:'Next.js',port:8090,health:'/ready'})
    expect(detectLaunch([{path:'Dockerfile',content:'EXPOSE 8080\nEXPOSE 8081'}])).toMatchObject({port:3000})
    expect(detectLaunch([{path:'requirements.txt',content:'fastapi==1'}])).toMatchObject({port:8000})
    expect(suggestion('Web_APP','north.host')).toBe('app-web-app-north-host')
    expect(suggestion('app','north'.repeat(50)).length).toBeLessThanOrEqual(40)
})

test('launch summary ignores missing and negative durations',()=>{
    const history = [10,20,30,40,-1].map(seconds=>({id:String(seconds), status:'running',started:new Date(0).toISOString(),
        finished:new Date(seconds*1000).toISOString()}))
    expect(historyStats([...history,{id:'x',status:'blocked',started:''}])).toEqual({passed:5,failed:1,median:25})
    expect(historyStats([]).median).toBeNull()
})

test('downloaded Cloudflare helper operates locally, skips matching records and stops on conflicts',()=>{
    const proof='hanasand-verification='+'a'.repeat(48)
    const script=cloudflareSetup('shop.example.org',proof,'web.hanasand.com')
    expect(()=>cloudflareSetup('x";print(1)','a','web.hanasand.com')).toThrow()
    execFileSync('python3',['-c',script.split('if __name__')[0]+`
rows = {HOST: [], '_hanasand.' + HOST: []}
new = changes(rows)
assert len(new) == 2
for item in new:
    rows[item['name']].append(item)
assert changes(rows) == []
rows[HOST].append({'type':'A','content':'192.0.2.3'})
try:
    changes(rows)
except SystemExit:
    pass
else:
    raise AssertionError()
`])
})
