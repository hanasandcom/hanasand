'use client'
import {createContext,useState,useEffect,type ReactNode} from 'react'
import type {GlobalSite} from './recentActivity'
import {browserApiBase} from './browserSetup'

export const ChecksContext = createContext<GlobalSite[] | null>(null)

export function PublicChecks({initial,children}: {initial: GlobalSite[] | null;children: ReactNode}) {
    const [sites,setSites] = useState(initial)
    useEffect(()=>{
        if(initial) return
        const controller = new AbortController()
        fetch(browserApiBase+'/browser/global-activity',{signal:controller.signal,credentials:'omit'})
            .then(async response => {
                if (!response.ok) throw Error()
                const data = await response.json()
                if (!controller.signal.aborted) setSites(Array.isArray(data.sites) ? data.sites : [])
            }).catch(()=>{if (!controller.signal.aborted) setSites([])})
        return () => controller.abort()
    },[initial])
    return <ChecksContext.Provider value={sites}>{children}</ChecksContext.Provider>
}
