import { useCallback, useEffect, useRef, useState } from 'react'
import { backendJsonRequest } from '@/utils/auth/backendJsonRequest'

export function useReceipts(storageKey: string, scope: string) {
    const [read,setRead] = useState<string[]>([])
    const [offline,setOffline] = useState(false)
    const queue = useRef(new Set<string>())
    const sync = useCallback(async (added: string[] = [])=>{
        for (const id of added) queue.current.add(id)
        const ids = [...queue.current].slice(0,500)
        try {
            const path = '/workspace/receipts'+(ids.length?'':'?scope='+encodeURIComponent(scope))
            const result = await backendJsonRequest<{ids: string[]}>(path,{
                errorMessage:'Sync unavailable',cache:'no-store',keepalive:ids.length>0 && ids.length<50,
                ...(ids.length?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({scope,ids})}:{})
            })
            setRead(prev=>[...new Set([...result.ids,...prev])].slice(0,500))
            for (const id of ids) queue.current.delete(id)
            setOffline(false)
        } catch { setOffline(true) }
    },[scope])
    useEffect(()=>{
        let previous: string[] = []
        try {
            const value = JSON.parse(localStorage.getItem(storageKey) || '[]')
            if (Array.isArray(value)) previous = value.filter(id=>typeof id==='string' && id.length<=256).slice(0,500)
        } catch { /* Browser storage is optional. */ }
        setRead(previous)
        void sync(previous)
        const refresh = ()=>{if (!document.hidden) void sync()}
        window.addEventListener('focus',refresh)
        const interval = setInterval(refresh,60000)
        return ()=>{clearInterval(interval); window.removeEventListener('focus',refresh)}
    },[storageKey,sync])
    function mark(ids: string[]) {
        const next = [...new Set([...ids,...read])].slice(0,500)
        setRead(next)
        try {localStorage.setItem(storageKey,JSON.stringify(next))} catch { /* Account copy remains available. */ }
        void sync(ids.slice(0,500))
    }
    return {read,mark,offline}
}
