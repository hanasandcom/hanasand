import {investigationDomain} from '../../../../components/ti/investigation'

const url='https://raw.githubusercontent.com/hagezi/dns-blocklists/main/adblock/tif.mini.txt'
const hour=3600000
type Snapshot={hosts: Set<string>;published: number;refresh: number}
let snapshot: Snapshot|undefined
let pending: Promise<Snapshot>|undefined
let retryAfter=0

export function parseFeed(body: string,now: number){
    const published=Date.parse(/^! Last modified: (.+)$/m.exec(body)?.[1]||'')
    if(!Number.isFinite(published)||published>now+300000||now-published>=8*hour||body.includes('@@'))throw Error('Unsupported feed')
    const hosts=new Set<string>()
    for(const row of body.split(/\r?\n/)){
        if(row.startsWith('||') && row.endsWith('^')){
            const host=investigationDomain(row.slice(2,-1))
            if(host)hosts.add(host)
        }
    }
    return {hosts,published,refresh:Math.min(now+hour,published+8*hour)}
}

async function refresh(){
    const response=await fetch(url,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)})
    if(!response.ok||!response.body)throw Error()
    const reader=response.body.getReader()
    const decoder=new TextDecoder()
    let bytes=0,body=''
    for(;;){
        const chunk=await reader.read()
        if(chunk.done)break
        bytes+=chunk.value.length
        if(bytes>8000000){await reader.cancel();throw Error()}
        body+=decoder.decode(chunk.value,{stream:true})
    }
    const next=parseFeed(body+decoder.decode(),Date.now())
    if(next.hosts.size<10000)throw Error()
    snapshot=next
    return next
}

export async function currentFeed(){
    if(snapshot && Date.now()<snapshot.refresh)return snapshot
    if(pending)return pending
    if(Date.now()<retryAfter)throw Error()
    pending=refresh().catch(error=>{retryAfter=Date.now()+60000;throw error}).finally(()=>{pending=undefined})
    return pending
}
