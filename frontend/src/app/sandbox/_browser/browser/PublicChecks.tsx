'use client'
import {createContext,useContext,useRef,useState,useEffect,type ReactNode} from 'react'
import type {GlobalSite} from './recentActivity'
import {browserApiBase} from './browserSetup'

export const ChecksContext = createContext<GlobalSite[] | null>(null)

export function PublicChecks({initial,children}: {initial: GlobalSite[] | null;children: ReactNode}) {
    const [sites,setSites] = useState(initial)
    useEffect(()=>{
        const controller = new AbortController()
        let timer: ReturnType<typeof setTimeout>
        let running = false
        let active = initial?.some(site=>site.pending)
        async function refresh(){
            if (running || document.hidden || controller.signal.aborted) return
            clearTimeout(timer)
            running=true
            try {
                const response=await fetch(browserApiBase+'/browser/global-activity',{
                    signal:AbortSignal.any([controller.signal,AbortSignal.timeout(8000)]),
                    credentials:'omit',cache:'no-store'
                })
                if (!response.ok) return
                const data=await response.json()
                if (!Array.isArray(data.sites) || controller.signal.aborted) return
                active=data.sites.some((site: GlobalSite)=>site.pending)
                setSites(data.sites)
            } catch {
                // Keep the last verified scores on transient errors.
            } finally {
                running=false
                if (!controller.signal.aborted) timer=setTimeout(refresh,active?5000:60000)
            }
        }
        document.addEventListener('visibilitychange',refresh)
        timer=setTimeout(refresh,initial?5000:0)
        return ()=>{
            clearTimeout(timer)
            controller.abort()
            document.removeEventListener('visibilitychange',refresh)
        }
    },[initial])
    return <ChecksContext.Provider value={sites}>{children}</ChecksContext.Provider>
}

export function useCompletedChecks(onComplete: () => void){
    const sites=useContext(ChecksContext)
    const previous=useRef(sites)
    useEffect(()=>{
        const completed=previous.current?.some(old=>old.pending && sites?.some(site=>site.host===old.host && !site.pending))
        previous.current=sites
        if(completed)onComplete()
    },[sites,onComplete])
}
