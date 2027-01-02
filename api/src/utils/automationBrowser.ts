import {reassessDownloads} from './browserReassessment.ts'
import {compareRelations,observedRelations} from './browserRelations.ts'
import {createHash} from 'node:crypto'
import WebSocket from 'ws'
import run from '#db'
import type {AutomationRow} from './automationTypes.ts'
import {browserTarget} from './browserTarget.ts'
import {compareVisual} from './automationVisual.ts'
import {issueMonitorGrant} from './monitorGrant.ts'

export type Scores={vt?: number;total?: number;alerts?: number}
export function reputation(scores: Scores){
    const {vt,total,alerts}=scores
    const valid=(v?: number): v is number=>Number.isSafeInteger(v)&&Number(v)>=0
    const hasVT=valid(vt)&&valid(total)&&total>0&&vt<=total
    const hasQuery=valid(alerts)
    const text='VirusTotal '+(hasVT?vt+'/'+total:'unavailable')+' · urlquery '+(hasQuery?alerts:'unavailable')
    return {text,warning:!hasVT||!hasQuery||vt>0||alerts>0}
}

type Capture={relations?: ReturnType<typeof observedRelations>;image: Buffer;scores: Scores;resultId: string}
export function collectBrowser(session: string,target: string,grant: string,endpoint='ws://hanasand_browser_api:8080/api/ws/browser/'){
    return new Promise<Capture>((resolve,reject)=>{
        const socket=new WebSocket(endpoint+session,{headers:{'x-monitor-browser-grant':grant},handshakeTimeout:8000,maxPayload:16000000})
        let done=false,settled=false,image: Buffer|undefined,resultId=''
        let relations: Capture['relations']
        const scores: Scores={}
        let settle: ReturnType<typeof setTimeout>|undefined
        const deadline=setTimeout(()=>finish(),65000)
        function finish(error?: string){
            if(done)return
            done=true
            clearTimeout(deadline)
            clearTimeout(settle)
            if(socket.readyState===WebSocket.OPEN)socket.send(JSON.stringify({type:'end'}))
            socket.close()
            if(error||!image)return reject(new Error(error||'Sandbox returned no screenshot.'))
            resolve({image,scores,resultId,relations})
        }
        socket.on('open',()=>socket.send(JSON.stringify({type:'start',target,transport:'frames',network:'regular'})))
        socket.on('error',()=>finish('Sandbox connection failed.'))
        socket.on('close',()=>finish())
        socket.on('message',raw=>{
            if(done)return
            let msg
            try{msg=JSON.parse(raw.toString())}catch{return}
            if(!msg)return
            if(msg.type==='error'||msg.type==='navigation_error')return finish('Sandbox could not load the homepage.')
            if(['quota_exhausted','concurrency_limit','run_exists'].includes(msg.state))return finish('Sandbox admission denied · '+msg.state)
            if(msg.type==='ready'&&/^[a-f0-9-]{36}$/.test(msg.run?.resultId))resultId=msg.run.resultId
            if(msg.type==='frame'&&typeof msg.image==='string'&&/^https?:/.test(msg.url)){
                const frame=observedRelations(msg.url,msg.networkSummary)
                if(frame.destination)relations={
                    destination:frame.destination,
                    files:[...new Set([...(relations?.files||[]),...frame.files])].slice(0,10),
                    hashes:[...new Set([...(relations?.hashes||[]),...frame.hashes])].slice(0,50),
                }
                if(msg.reason==='initial_target'||!image||!settled)image=Buffer.from(msg.image,'base64')
                if(msg.reason==='initial_target')settled=true
            }
            if(msg.type==='tool_capture'&&!msg.error){
                const a=msg.toolAnalysis
                if(a?.toolKind==='virustotal'&&Number.isInteger(a.vendorFlagged)){
                    scores.vt=a.vendorFlagged
                    scores.total=a.vendorTotal
                }
                if(a?.toolKind==='urlquery'&&Number.isInteger(a.alertCount))scores.alerts=a.alertCount
            }
            if(msg.type==='ended')return finish()
            if(!settle&&image&&scores.vt!==undefined&&scores.alerts!==undefined)settle=setTimeout(()=>finish(),2500)
        })
    })
}

export async function browserCheck(automation: AutomationRow,value: string,id: string,collect=collectBrowser){
    const target=browserTarget(value)
    if(!target||!id)throw new Error('A public HTTPS homepage and run are required.')
    const key=createHash('sha256').update(JSON.stringify([automation.id,id])).digest('hex').slice(0,32)
    const session='regular-'+[key.slice(0,8),key.slice(8,12),key.slice(12,16),key.slice(16,20),key.slice(20)].join('-')
    const grant=await issueMonitorGrant(id,automation.id,automation.owner_id,target,session)
    const {image,scores,resultId,relations}=await collect(session,target,grant)
    const prior=await run(`SELECT artifacts FROM agent_automation_runs WHERE automation_id=$1 AND owner_id=$2 AND id<>$3
        AND EXISTS (SELECT 1 FROM jsonb_array_elements(artifacts) item WHERE item->>'label' LIKE 'Visual fingerprint %')
        ORDER BY started_at DESC, id DESC LIMIT 5`,[automation.id,automation.owner_id,id])
    const visual=compareVisual(target,image,prior.rows[0]?.artifacts,prior.rows.slice(1).map(row=>row.artifacts))
    const checks=reputation(scores)
    const links=compareRelations(target,relations,prior.rows.map(row=>row.artifacts))
    if(relations?.files.length&&!links.changes.some(change=>change.startsWith('New flagged download from ')))
        links.changes.push('Flagged download from '+relations.files[0].split(' ')[0])
    const review=await reassessDownloads(run,automation,target,relations?.hashes||[])
    links.changes.push(...review.changes)
    const artifacts=[...visual.artifacts,...links.artifacts,...review.artifacts,{type:'log',label:'Reputation',text:checks.text},
        {type:'log',label:'Visual change',text:visual.message},
        ...(resultId?[{type:'link',label:'Sandbox report',href:'/sandbox/'+resultId+'?run='+session}]:[])]
    return {message:[new URL(target).hostname,visual.message,...links.changes,checks.text].join(' · '),warning:visual.warning||checks.warning||links.changes.length>0,artifacts}
}
