'use client'
import {useState,useEffect} from 'react'
import {ShieldAlert} from 'lucide-react'
import {investigationDomain} from './investigation'
import {ProfileLink} from './ProfileLink'

export function DomainMatches({hosts}: {hosts: string[]}){
    const body=JSON.stringify([...new Set(hosts.map(investigationDomain).filter(Boolean))].slice(0,200))
    const [result,setResult]=useState<{body: string;published: number;matches: string[]}>()
    const [error,setError]=useState('')
    useEffect(()=>{
        if(body==='[]')return
        const controller=new AbortController()
        fetch('/api/ti/domain-matches',{method:'POST',headers:{'Content-Type':'application/json'},body,signal:controller.signal,redirect:'error'})
            .then(async response=>{
                if(!response.ok)throw Error()
                const data=await response.json()
                if(!controller.signal.aborted)setResult({...data,body})
            }).catch(()=>{if(!controller.signal.aborted)setError(body)})
        return ()=>controller.abort()
    },[body])
    if(body===error)return <span className='text-xs text-ui-muted'>HaGeZi feed unavailable</span>
    if(result?.body!==body||!result.matches.length)return null
    return <div className='grid gap-1 py-2 text-xs'>
        <div className='flex flex-wrap items-center gap-2 text-ui-warning'><ShieldAlert size={14}/>
            <a href='https://github.com/hagezi/dns-blocklists#tifmini' target='_blank' rel='noopener noreferrer' className='hover:underline'>HaGeZi TIF Mini</a>
            <span>{new Date(result.published).toLocaleString()}</span>
            <a href='https://github.com/hagezi/dns-blocklists/issues' target='_blank' rel='noopener noreferrer' className='text-ui-muted hover:underline'>Report error</a>
        </div>
        {result.matches.map(host=><ProfileLink key={host} value={host}/>)}
    </div>
}
