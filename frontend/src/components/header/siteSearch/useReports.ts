import {getOrCreateBrowserClientId} from '@/app/sandbox/_browser/browser/browserClientId'
import {useEffect,useState} from 'react'
import {clientIdStorageKey} from '@/app/sandbox/_browser/browser/browserSetup'
import {fetchPagedBrowserHistory} from '@/app/sandbox/_browser/browser/historyApi'
import {indicator} from '@/components/ti/investigation'
import type {SearchItem} from './types'

export function useReports(term: string,token: boolean){
    const [reports,setReports]=useState<SearchItem[]>([])
    const enabled=term.length>=2
    useEffect(()=>{
        setReports([])
        if(!enabled)return
        const id=token?getOrCreateBrowserClientId():document.cookie.split('; ')
            .find(c=>c.startsWith(clientIdStorageKey+'='))?.slice(clientIdStorageKey.length+1)
        if(!id||id==='browser-storage-unavailable'||!/^[-\w]+$/.test(id))return
        const controller=new AbortController()
        const {signal}=controller
        async function load(client: string){
            const items: SearchItem[]=[]
            let offset: number|null=0
            for(let page=0;page<5&&offset!==null&&!signal.aborted;page++){
                const data=await fetchPagedBrowserHistory(client,offset,signal)
                for(const run of data.runs){
                    const host=indicator(run.target)
                    if(!host||run.status==='running')continue
                    items.push({id:'report:'+run.id,title:host,detail:new Date(run.startedAt).toLocaleString(),
                        href:'/sandbox/'+encodeURIComponent(run.resultId)+'?run='+encodeURIComponent(run.id)})
                }
                if(!signal.aborted)setReports([...items])
                offset=data.nextOffset
            }
        }
        const timer=setTimeout(()=>void load(id).catch(()=>{}),180)
        return ()=>{clearTimeout(timer);controller.abort()}
    },[enabled,token])
    return enabled?reports.filter(r=>r.title.includes(term)).slice(0,4):[]
}
