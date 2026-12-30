'use client'
import {Bell,BellRing,LoaderCircle} from 'lucide-react'
import {useEffect,useRef,useState} from 'react'
import {createAutomation,fetchAutomations} from '@/utils/automations/client'
import {workflowDraft} from '@/app/dashboard/automation/workflows'
import {reportDomain} from './investigation'

export function WatchDomain({target}: {target: string}){
    const domain=reportDomain(target)
    if(!domain||/\.(test|invalid|example)$/.test(domain))return null
    return <Watch key={domain} domain={domain}/>
}

function Watch({domain}: {domain: string}){
    const [state,set]=useState<'idle'|'busy'|'active'|'manage'>('idle')
    const lock=useRef(false)
    const targetUrl='https://'+domain+'/'
    const lookup=async()=>{
        const {automations}=await fetchAutomations()
        return automations.find(a=>a.monitoringType==='browser'&&a.status!=='archived'&&
            a.targetUrl?.replace(/\/$/,'')===targetUrl.slice(0,-1))
    }
    useEffect(()=>{
        let live=true
        void lookup().then(item=>{
            if(live&&item&&!lock.current)set(item.status==='active'?'active':'manage')
        }).catch(()=>{})
        return ()=>{live=false}
    },[domain])
    const label=state==='active'?'Manage watch':state==='manage'?'Set up monitoring':'Watch '+domain+' hourly · Screenshots and reputation'
    const style='grid size-9 shrink-0 place-items-center rounded-lg text-ui-muted hover:bg-ui-raised hover:text-ui-text'
    if(state==='active'||state==='manage')return <a className={style} title={label} aria-label={label}
        href={state==='active'?'/automation':'/automation?setup=browser&domain='+domain}>
        {state==='active'?<BellRing size={17} className='text-ui-text'/>:<Bell size={17}/>}
    </a>
    return <button type='button' className={style} title={label} aria-label={label} disabled={state==='busy'} onClick={async()=>{
        if(lock.current)return
        lock.current=true
        set('busy')
        try{
            const existing=await lookup()
            if(existing){set(existing.status==='active'?'active':'manage');return}
            await createAutomation({...workflowDraft('browser'),name:'Watch '+domain,targetUrl})
            set('active')
        }catch{window.location.assign('/automation?setup=browser&domain='+domain)}
        finally{lock.current=false}
    }}>{state==='busy'?<LoaderCircle className='animate-spin' size={17}/>:<Bell size={17}/>}</button>
}
