import {useEffect,useState} from 'react'
import {findReports,hrefFor,sitePath} from '@/app/sandbox/_browser/browser/reportSearch'
import {investigationDomain} from '@/components/ti/investigation'
import type {SearchItem} from './types'

export function useReports(term: string,token: boolean){
    const [data,setData]=useState<{term: string;token: boolean;items: SearchItem[]}>()
    useEffect(()=>{
        if(term.length<2||term.length>160)return
        const controller=new AbortController()
        const timer=setTimeout(()=>{
            void findReports({term},controller.signal).then(({runs})=>{
                if(!controller.signal.aborted)setData({term,token,items:runs.slice(0,4).map(r=>({
                    id:'report:'+r.id,title:r.host,detail:new Date(r.startedAt).toLocaleString(),href:hrefFor(r),
                }))})
            }).catch(()=>{})
        },250)
        return ()=>{clearTimeout(timer);controller.abort()}
    },[term,token])
    const items=data?.term===term&&data.token===token?data.items:[]
    const domain=investigationDomain(term)
    return domain?[{id:'site:'+domain,title:domain,detail:'Domain profile',href:sitePath(domain)},...items]:items
}
