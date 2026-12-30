import {browserApiBase} from './browserSetup'
import {ensureBrowserIdentitySession} from './browserSession'
import {getOrCreateBrowserClientId} from './browserClientId'

export type Hit={id: string;resultId: string;host: string;startedAt: string;category: string;verdict?: string;vt?: string;uq?: string}
export const hrefFor=(r: Hit)=>'/sandbox/'+encodeURIComponent(r.resultId)+'?run='+encodeURIComponent(r.id)
export const sitePath=(host: string)=>'/sandbox/site/'+encodeURIComponent(host)

export async function findReports(input: {site?: string;term?: string;mode?: string;offset?: number},signal: AbortSignal){
    await ensureBrowserIdentitySession()
    const clientId=getOrCreateBrowserClientId()
    if(clientId==='browser-storage-unavailable')throw Error()
    const res=await fetch(browserApiBase+'/browser/reports/search',{
        method:'POST',credentials:'include',cache:'no-store',redirect:'error',signal,
        headers:{'Content-Type':'application/json'},body:JSON.stringify({...input,clientId}),
    })
    if(!res.ok)throw Error()
    return await res.json() as {runs: Hit[];nextOffset: number|null}
}
