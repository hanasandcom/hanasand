import {expect,test,mock} from 'bun:test'
import Fastify from 'fastify'
import {encode} from 'jpeg-js'
import {WebSocketServer} from 'ws'

const modulePath=process.env.PUSH_TEST_PGLITE_MODULE
if(modulePath){
    test('scheduled and incident browser grants bind target, session and owner and cannot be replayed',async()=>{
        const {PGlite}=await import(modulePath)
        const db=new PGlite()
        mock.module('../../src/utils/db.ts',()=>({default:db.query.bind(db)}))
        const {registerMonitorGrants,issueMonitorGrant}=await import('../../src/utils/monitorGrant.ts')
        const {collectBrowser,reputation,browserCheck}=await import('../../src/utils/automationBrowser.ts')
        const app=Fastify()
        registerMonitorGrants(app)
        const target='https://example.org/'
        await db.exec(`CREATE TABLE agent_automations(id text, owner_id text, status text,monitoring_type text,target_url text,json_rule jsonb);
            CREATE TABLE agent_automation_runs(id text, automation_id text,owner_id text,status text,check_details jsonb,artifacts jsonb default '[]',started_at timestamptz default now());
            INSERT INTO agent_automations VALUES ('a','owner','active','browser','https://example.org/',null),
            ('b','owner','active','push','source','{"browserTarget":"https://example.org/"}');
            INSERT INTO agent_automation_runs VALUES ('1','a','owner','running',null,'[]',now()),('2','b','owner','failed','{"browserStatus":"running"}','[]',now());`)
        const server=new WebSocketServer({port:0,host:'127.0.0.1'})
        await new Promise<void>(resolve=>server.once('listening',resolve))
        const address=server.address()
        if(!address||typeof address==='string')throw Error('No listener')
        const endpoint='ws://127.0.0.1:'+address.port+'/'
        const jpeg=encode({width:320,height:180,data:Buffer.alloc(320*180*4,255)}).data
        const redeem=(grant: string,run: string,url=target)=>app.inject({method:'POST',url:'/internal/monitor-browser-grants',payload:{grant,run,target:url}})
        let destination=target
        server.on('connection',(ws,req)=>ws.once('message',async raw=>{
            const session=req.url!.slice(1)
            const result=await redeem(String(req.headers['x-monitor-browser-grant']),session,JSON.parse(raw.toString()).target)
            if(result.statusCode!==200||result.json().id!=='owner')return ws.close()
            for(const msg of [{type:'frame',image:jpeg.toString('base64'),url:destination},
                {type:'tool_capture',toolAnalysis:{toolKind:'virustotal',vendorFlagged:0,vendorTotal:92}},
                {type:'tool_capture',toolAnalysis:{toolKind:'urlquery',alertCount:1}},{type:'ended'}])ws.send(JSON.stringify(msg))
        }))
        try{
            for(const [id,key] of [['1','a'],['2','b']] as const){
                const session='regular-'+crypto.randomUUID()
                const grant=await issueMonitorGrant(id,key,'owner',target,session)
                expect((await redeem(grant,session,'https://example.net/')).statusCode).toBe(403)
                expect((await redeem(grant,'regular-'+crypto.randomUUID())).statusCode).toBe(403)
                const result=await collectBrowser(session,target,grant,endpoint)
                expect(result.image.equals(jpeg)).toBe(true)
                expect(reputation(result.scores)).toEqual({warning:true,text:'VirusTotal 0/92 · urlquery 1'})
                expect((await redeem(grant,session)).statusCode).toBe(403)
            }
            const collect=(session: string,url: string,token: string)=>collectBrowser(session,url,token,endpoint)
            const automation={id:'a',owner_id:'owner'} as Parameters<typeof browserCheck>[0]
            const first=await browserCheck(automation,target,'1',collect)
            expect(first.message).toContain('Visual baseline saved')
            expect(first.warning).toBe(true)
            await db.query('UPDATE agent_automation_runs SET artifacts=$1::jsonb,status=\'completed\' WHERE id=\'1\'',[JSON.stringify(first.artifacts)])
            await db.exec('INSERT INTO agent_automation_runs(id,automation_id,owner_id,status) VALUES (\'3\',\'a\',\'owner\',\'running\')')
            destination='https://changed.test/path?secret=private'
            const second=await browserCheck(automation,target,'3',collect)
            expect(second.message).toContain('Destination changed')
            expect(second.message).toContain('changed.test')
            expect(JSON.stringify(second)).not.toContain('secret=private')
            expect(second.message).toContain('No visual change')
            expect(second.message).toContain('urlquery 1')
            expect(reputation({}).warning).toBe(true)
            expect(reputation({vt:0,total:92,alerts:0}).warning).toBe(false)
        }finally{server.close();await app.close();await db.close()}
    },20000)
}
