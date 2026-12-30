'use client'

import { useEffect, useState } from 'react'
import { ArrowUpRight, RefreshCw } from 'lucide-react'
import { Insights } from './insights'
import type { Package } from '../../pricing/estimate'
import { BillingControls } from './billingControls'
import { deltaLabel, upgradeFor } from '../../pricing/upgrade'
import { forecast } from './forecast'
import { Activity, labels, tab } from './activity'
import { WeeklyReport } from './weeklyReport'
import Link from 'next/link'

export type Meter = { key: string, limit: number | null, used: number | null, remaining: number | null, startsAt?: string, resetsAt?: string }
type Point = { day: string, key: string, amount: number }
export type Run = { member?: string, project?: string, cost?: number, runs?: number, hour?: string | null, day: string, model: string, platform: string, input: number, output: number, tools: number, title: string, chat: string }
export type Message = {hour?: string | null, day: string, model: string, platform: string, messages: number}
export type UsageData = {
    entitlements?: {planId: string, quotas: Package}[]
    packageSubscription?: {active: boolean, monthlyNok: number}
    spend?: {recurring: number, pending: number, unknown: boolean}
    alertThreshold?: number
    checkoutLimit?: number | null
    memberUsage?: {name: string, runs: number, tokens: number}[]
    hourly?: Point[], runs?: Run[], messages?: Message[], quotas: Meter[], history: Point[] }
function format(key: string, value: number) {
    if (key !== 'logBytes') return value.toLocaleString('en-US')
    if (value < 1000) return value + ' B'
    const i = Math.min(3,Math.floor(Math.log10(value)/3))
    return (value / 1000 ** i).toLocaleString('en-US', { maximumFractionDigits: 2 }) + [' B',' KB',' MB',' GB'][i]
}

export default function Usage({ data, refresh, children, plan }: { children: React.ReactNode, plan?: React.ReactNode, data: UsageData | null, refresh: () => void }) {
    const [view,setView] = useState('overview')
    useEffect(() => {
        const update = () => setView(new URLSearchParams(location.search).get('view') || 'overview')
        update()
        if (location.hash === '#container-host-options') {
            const el = document.getElementById('container-host-options')
            const group = el?.closest('details')
            if (group) { group.open = true; el?.scrollIntoView() }
        }
        window.addEventListener('popstate',update)
        return () => window.removeEventListener('popstate',update)
    }, [])
    const meters = data?.quotas.filter(m=>m.limit!=null || m.used) || []
    return <section className='mx-auto w-full max-w-2xl py-10 md:py-20 text-ui-text'>
        <div className='flex items-center justify-between gap-2'>
            <h1 className='text-3xl font-bold tracking-tight'>Usage & billing</h1>
            <button onClick={refresh} aria-label='Refresh usage' className='rounded-full p-3 hover:bg-ui-raised'><RefreshCw size={16} /></button>
        </div>
        <nav className='mt-6 flex flex-wrap items-center gap-1 border-b border-ui-border pb-4'>
            <div className='flex rounded-xl bg-ui-panel p-1'>
                {['Overview','Analytics','Weekly'].map((title,i) => <button key={title} className={tab}
                    aria-pressed={view===title.toLowerCase()}
                    onClick={() => {
                        window.history.pushState(null,'',i ? '?view='+title.toLowerCase() : location.pathname)
                        setView(title.toLowerCase())
                    }}>{title}</button>)}
            </div>
            <Link href='/pricing' className='ml-auto flex items-center gap-1 text-sm'>Plans <ArrowUpRight size={14}/></Link>
        </nav>
        {!data ? <p role='status' className='py-6 text-sm text-ui-muted'>Usage data is unavailable. Refresh to try again.</p>
            : view==='weekly' ? <WeeklyReport data={data}/>
                : view==='analytics' ? <Activity data={data} />
                    : <>{plan}<Insights data={data} labels={labels} refresh={refresh}/>
                        <div className='mb-6'>{meters.length ? meters.map(m => {
                            const expected = forecast(m)
                            const upgrade = upgradeFor(data, m)
                            return <div key={m.key} className='grid gap-2 border-b border-ui-border py-4 text-sm'>
                                <div className='flex flex-wrap justify-between gap-1'>
                                    <span>{labels[m.key] || m.key}</span>
                                    <span className='tabular-nums text-ui-muted'>
                                        {m.used == null ? 'Reading unavailable' : format(m.key,m.used)}
                                        {m.limit != null && ' / ' + format(m.key,m.limit)}</span>
                                </div>
                                {m.used != null && m.limit != null && m.limit>0 && <>
                                    <div className='h-1.5 overflow-hidden rounded-full bg-ui-raised'>
                                        <div className='h-full rounded-full bg-ui-danger'
                                            style={{width: Math.min(100,100*m.used/m.limit)+'%'}} />
                                    </div>
                                    <div className='flex justify-between text-xs text-ui-muted'>
                                        <span>{m.resetsAt ? 'Resets ' + new Date(m.resetsAt).toLocaleString() : 'Current allocation'}</span>
                                        <span>{Math.floor(100*(m.remaining || 0)/m.limit)}% left</span>
                                    </div>
                                </>}
                                {upgrade && <Link className='w-fit text-xs hover:underline' href={upgrade.href}>
                                    Review {upgrade.next} {upgrade.unit} · {deltaLabel(upgrade.delta)} ↗
                                </Link>}
                                {!upgrade && m.limit != null && m.limit>0 && m.used != null && m.used>=m.limit*0.8 &&
                            (expected==null || expected<=m.limit) && m.key!=='monthlyNok' &&
                            <Link className='w-fit text-xs' href='/pricing'>Compare plans for more {labels[m.key] || m.key} ↗</Link>}
                                {m.key === 'compute' && m.limit != null && m.used != null && m.used > m.limit &&
                            <p className='text-xs text-ui-muted'>
                                Existing instances count toward this limit. Free up capacity or change plans to add another.</p>}
                                {expected != null && m.limit != null &&
                                <div className='flex flex-wrap justify-between gap-2 text-xs text-ui-muted'>
                                    <span>Projected at reset · {format(m.key,expected)}</span>
                                    {!upgrade && expected > m.limit && <Link className='text-ui-text'
                                        href='/pricing'>Compare plans for {format(m.key,expected)} {labels[m.key]} ↗</Link>}
                                </div>}
                            </div>}) : <p role='status' className='py-4 text-sm text-ui-muted'>No metered usage to report yet.</p>}</div>
                        <BillingControls data={data} refresh={refresh}/>
                        <Activity data={data} compact/>
                        {children}</>}
    </section>
}
