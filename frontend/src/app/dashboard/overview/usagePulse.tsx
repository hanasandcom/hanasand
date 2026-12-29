'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Activity, ArrowUpRight } from 'lucide-react'

type Reading = {key: string, used: number | null, limit: number | null}
type Status = {quotas: Reading[],history: {day: string,key: string,amount: number}[]}
const compact = Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1})

export default function UsagePulse() {
    const [status,set] = useState<Status | null>()
    useEffect(()=>{
        const controller = new AbortController()
        void fetch('/api/billing/status',{signal:controller.signal,cache:'no-store'}).then(async response=>{
            if (!response.ok) throw new Error()
            const data = await response.json()
            if (!controller.signal.aborted) set(data)
        }).catch(()=>{if (!controller.signal.aborted) set(null)})
        return ()=>controller.abort()
    },[])
    const quota = status?.quotas?.find(r=>r.key==='aiTokens')
    const logs = status?.history?.filter(r=>r.key==='logBytes').slice(-7) || []
    const peak = Math.max(1,...logs.map(r=>r.amount))
    const previous = logs.slice(0,-1)
    const average = previous.reduce((n,r)=>n+r.amount,0)/previous.length
    const latest = logs[logs.length-1]
    const spike = previous.length>=2 && average>0 && latest.amount>=2*average
    return <Link href='/subscription?view=analytics' className={'mt-5 flex flex-wrap items-center gap-4 rounded-xl border'
                + ' border-ui-border bg-ui-panel px-4 py-3 text-sm hover:bg-ui-raised'}>
        <span className='flex items-center gap-2'><Activity size={16}/> Usage</span>
        {quota?.used!=null && quota.limit!=null && <span className='text-ui-muted'>
            {compact.format(quota.used)} / {compact.format(quota.limit)} AI tokens</span>}
        {latest && <span className='flex items-center gap-2 text-ui-muted'>
            <span className='flex h-6 items-end gap-1'>
                {logs.map(row=><span key={row.day} title={row.day+' · '+compact.format(row.amount)+' B'}
                    className='w-1.5 rounded-t-sm bg-ui-danger' style={{height:row.amount/peak*100+'%'}}/>)}
            </span>
            {compact.format(latest.amount)} B logs · {latest.day}
            {spike && <span className='text-ui-danger'>{(latest.amount/average).toFixed(1)}× recent average</span>}
        </span>}
        {status===null && <span className='text-xs text-ui-muted'>Usage unavailable</span>}
        <ArrowUpRight size={16} className='ml-auto'/>
    </Link>
}
