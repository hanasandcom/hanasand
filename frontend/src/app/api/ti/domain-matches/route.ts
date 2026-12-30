import {investigationDomain} from '../../../../components/ti/investigation'
import {currentFeed} from './feed'

export async function POST(request: Request){
    const headers={'Cache-Control':'private, no-store'}
    if(request.headers.get('content-type')!=='application/json'||Number(request.headers.get('content-length'))>65536)
        return new Response(null,{status:400,headers})
    const reader=request.body?.getReader()
    if(!reader)return new Response(null,{status:400,headers})
    let body=''
    for(;;){
        const chunk=await reader.read()
        if(chunk.done)break
        if(body.length+chunk.value.length>65536){
            await reader.cancel()
            return new Response(null,{status:413,headers})
        }
        body+=new TextDecoder().decode(chunk.value)
    }
    let hosts: unknown
    try{hosts=JSON.parse(body)}catch{return new Response(null,{status:400,headers})}
    if(!Array.isArray(hosts)||!hosts.length||hosts.length>200||hosts.some(h=>!h||investigationDomain(h)!==h))
        return new Response(null,{status:400,headers})
    try{
        const feed=await currentFeed()
        return Response.json({published:feed.published,matches:hosts.filter(h=>feed.hosts.has(h))},{headers})
    }catch{return new Response(null,{status:503,headers})}
}
