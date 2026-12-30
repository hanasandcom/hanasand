'use client'

import { useEffect, useState } from 'react'
import { ArrowUpRight, RefreshCw } from 'lucide-react'
import { Insights, Attribution } from './insights'
import type { Package } from '../../pricing/estimate'
import { BillingControls } from './billingControls'
import { forecast } from './forecast'
import { Chart, date, sum, number, modelLabel } from './usageChart'
import Link from 'next/link'

export type Meter = { key: string, limit: number | null, used: number | null, remaining: number | null, startsAt?: string, resetsAt?: string }
type Point = { day: string, key: string, amount: number }
export type Run = { member?: string, project?: string, cost?: number, runs?: number, hour?: string | null, day: string, model: string, platform: string, input: number, output: number, tools: number, title: string, chat: string }
type Message = {hour?: string | null, day: string, model: string, platform: string, messages: number}
export type UsageData = {
    entitlements?: {planId: string, quotas: Package}[]
    packageSubscription?: {active: boolean, monthlyNok: number}
    spend?: {recurring: number, pending: number, unknown: boolean}
    alertThreshold?: number
    checkoutLimit?: number | null
    memberUsage?: {name: string, runs: number, tokens: number}[]
    hourly?: Point[], runs?: Run[], messages?: Message[], quotas: Meter[], history: Point[] }
const labels: Record<string,string> = {
    monthlyNok:'Spending limit', aiRuns: 'Completed AI runs', browserRuns: 'Sandbox activity', newTests: 'New load tests',
    aiTokens: 'AI tokens', logBytes: 'Logs', checks: 'Load tests', browser: 'Sandbox runs', compute: 'VMs & containers',
    searchesPerDay: 'Intelligence searches', watchTerms: 'Watch terms', monitoredTargets: 'Scanner targets', seats: 'Seats',
}
const tab = 'rounded-lg px-3 py-2 text-sm text-ui-muted aria-pressed:bg-ui-raised aria-pressed:text-ui-text'
function format(key: string, value: number) {
    if (key !== 'logBytes') return value.toLocaleString('en-US')
    if (value < 1000) return value + ' B'
    const i = Math.min(3,Math.floor(Math.log10(value)/3))
    return (value / 1000 ** i).toLocaleString('en-US', { maximumFractionDigits: 2 }) + [' B',' KB',' MB',' GB'][i]
}

function Activity({data,compact=false}: {data: UsageData,compact?: boolean}) {
    const [period,setPeriod] = useState(compact?30:7)
    const [group,setGroup] = useState<'model'|'platform'>('model')
    const [metric,setMetric] = useState('')
    const hourly = period===24
    const step = hourly?3600000:86400000
    const endTime = Math.floor(Date.now()/step)*step
    const days = Array.from({length:period},(_,i)=>{
        const iso = new Date(endTime-(period-1-i)*step).toISOString()
        return hourly?iso.slice(0,19)+'Z':iso.slice(0,10)
    })
    function windowRows<T extends Run | Message>(rows: T[]) {
        return rows.map(r=>hourly?{...r,day:r.hour || ''}:r).filter(r=>days.includes(r.day))
    }
    const runs = windowRows(data.runs || [])
    const messages = windowRows(data.messages || [])
    const tokens = (r: Run)=>Number(r.input)+Number(r.output)
    const byDay = <T extends {day: string},>(items: T[],get: (r: T) => number)=>days.map(day=>sum(items.filter(r=>r.day===day).map(get)))
    function grouped<T extends {model: string, platform: string,day: string}>(items: T[],get: (r: T) => number) {
        const platforms = ['Web','Desktop','Mobile','CLI']
        const label = (r: T) => group==='model' ? modelLabel(r.model) : platforms.includes(r.platform) ? r.platform : 'Unknown'
        const totals = new Map<string,number>()
        for (const r of items) totals.set(label(r),(totals.get(label(r))||0)+get(r))
        const names = [...totals.keys()].sort((a,b)=>totals.get(b)!-totals.get(a)!)
        const groups = group==='platform' ? [...platforms,...(totals.has('Unknown')?['Unknown']:[])] : names.slice(0,5)
        return groups.map((name,i)=>{
            const rest = group==='model' && i===4 && names.length>5
            return {label:rest?'Remaining models':name,
                values:byDay(items.filter(r=>rest?!groups.slice(0,4).includes(label(r)):label(r)===name),get)}
        })
    }
    const chats = new Map<string,{title: string,total: number}>()
    for (const r of runs) if (r.chat) chats.set(r.chat,{title:r.title,total:(chats.get(r.chat)?.total||0)+tokens(r)})
    const history = (hourly?data.hourly:data.history) || []
    const keys = [...new Set(history.map(p=>p.key))]
    const selected = keys.includes(metric)?metric:keys[0]
    const chart = <Chart title={compact?'Recent AI tokens':'AI token usage'} days={days} series={compact?[
        {label:'Input',values:byDay(runs,r=>Number(r.input))},{label:'Output',values:byDay(runs,r=>Number(r.output))}
    ]:grouped(runs,tokens)}/>
    if (compact) return chart
    return <>
        <div className='flex flex-wrap items-center justify-between gap-2 py-4 text-xs text-ui-muted'>
            {date(days[0])} – {hourly?'now':date(days[period-1])} UTC
            <div className='rounded-xl bg-ui-panel p-1'>{[24,7,30].map(n=><button key={n} className={tab} aria-pressed={period===n} onClick={()=>setPeriod(n)}>{n===24?'24h':n+' days'}</button>)}</div>
        </div>
        <div className='mb-4 flex w-fit rounded-xl bg-ui-panel p-1' role='group' aria-label='Group AI usage'>
            {(['model','platform'] as const).map(key=><button key={key} className={tab} aria-pressed={group===key}
                onClick={()=>setGroup(key)}>{key==='model'?'By model':'By platform'}</button>)}
        </div>
        {group==='platform' && [...runs,...messages].some(r=>!r.platform || r.platform==='Unknown') &&
            <p className='mb-4 text-xs text-ui-muted'>Unknown includes activity recorded before platform tracking began.</p>}
        {chart}
        <Attribution runs={runs}/>
        {!!chats.size && <section className='border-t border-ui-border py-5 text-sm'>
            <h2 className='mb-3 font-semibold'>Top conversations</h2>
            {[...chats].sort((a,b)=>b[1].total-a[1].total).slice(0,5).map(([id,c])=><details key={id}>
                <summary className='flex cursor-pointer justify-between gap-4 py-2'><span className='truncate'>{c.title}</span><span className='shrink-0 text-ui-muted'>{number(c.total)} tokens</span></summary>
                <div className='grid gap-2 rounded-lg bg-ui-panel p-3 text-xs'>{grouped(runs.filter(r=>r.chat===id),tokens).map(s=><p key={s.label}>{s.label} · {number(sum(s.values))}</p>)}
                    <Link href={'/ai/'+encodeURIComponent(id)}>Open conversation ↗</Link></div>
            </details>)}
        </section>}
        {!hourly && runs.length>0 && <section className='border-t border-ui-border py-5 text-sm'>
            <h2 className='mb-3 font-semibold'>Usage by week</h2>
            {Array.from({length:Math.ceil(days.length/7)},(_,i)=>{
                const end = days.length-i*7
                const week = days.slice(Math.max(0,end-7),end)
                const group = runs.filter(r=>week.includes(r.day))
                if (!group.length) return null
                return <details key={end}>
                    <summary className='flex cursor-pointer justify-between py-2'>{date(week[0])} – {date(week[week.length-1])}
                        <span className='text-ui-muted'>{number(sum(group.map(tokens)))} tokens</span></summary>
                    <div className='rounded-lg bg-ui-panel p-3 text-xs'>{sum(group.map(r=>r.runs ?? 1))} runs · {number(sum(group.map(r=>Number(r.tools))))} tool calls</div>
                </details>
            })}
        </section>}
        <Chart title={'Tool calls by '+group} days={days} line series={grouped(runs,r=>Number(r.tools))}/>
        <Chart title={'Assistant messages by '+group} days={days} line series={grouped(messages,r=>r.messages)}/>
        {selected && <><select aria-label='Usage metric' className='mb-3 rounded-lg bg-ui-panel p-2 text-sm' value={selected} onChange={e=>setMetric(e.target.value)}>
            {keys.map(k=><option key={k} value={k}>{labels[k]||k}</option>)}</select>
        <Chart title={selected==='logBytes'?'Log bytes':'Product activity'} days={days}
            series={[{label:labels[selected]||selected,values:byDay(history.filter(p=>p.key===selected),p=>p.amount)}]}/></>}
    </>
}

export default function Usage({ data, refresh, children, plan }: { children: React.ReactNode, plan?: React.ReactNode, data: UsageData | null, refresh: () => void }) {
    const [analytics,setAnalytics] = useState(false)
    useEffect(() => {
        const update = () => setAnalytics(new URLSearchParams(location.search).get('view') === 'analytics')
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
        <nav className='mt-6 flex items-center gap-1 border-b border-ui-border pb-4'>
            <div className='flex rounded-xl bg-ui-panel p-1'>
                {['Overview','Analytics'].map((title,i) => <button key={title} className={tab} aria-pressed={analytics===Boolean(i)}
                    onClick={() => {
                        window.history.pushState(null,'',i ? '?view=analytics' : location.pathname)
                        setAnalytics(Boolean(i))
                    }}>{title}</button>)}
            </div>
            <Link href='/pricing' className='ml-auto flex items-center gap-1 text-sm'>Plans <ArrowUpRight size={14}/></Link>
        </nav>
        {!data ? <p role='status' className='py-6 text-sm text-ui-muted'>Usage data is unavailable. Refresh to try again.</p>
            : analytics ? <Activity data={data} />
                : <>{plan}<Insights data={data} labels={labels} refresh={refresh}/><div className='mb-6'>{meters.length ? meters.map(m => {
                    const expected = forecast(m)
                    return <div key={m.key} className='grid gap-2 border-b border-ui-border py-4 text-sm'>
                        <div className='flex flex-wrap justify-between gap-1'>
                            <span>{labels[m.key] || m.key}</span>
                            <span className='tabular-nums text-ui-muted'>{m.used == null ? 'Reading unavailable' : format(m.key,m.used)}
                                {m.limit != null && ' / ' + format(m.key,m.limit)}</span>
                        </div>
                        {m.used != null && m.limit != null && m.limit>0 && <>
                            <div className='h-1.5 overflow-hidden rounded-full bg-ui-raised'>
                                <div className='h-full rounded-full bg-ui-danger' style={{width: Math.min(100,100*m.used/m.limit)+'%'}} />
                            </div>
                            <div className='flex justify-between text-xs text-ui-muted'>
                                <span>{m.resetsAt ? 'Resets ' + new Date(m.resetsAt).toLocaleString() : 'Current allocation'}</span>
                                <span>{Math.floor(100*(m.remaining || 0)/m.limit)}% left</span>
                            </div>
                        </>}
                        {m.key === 'compute' && m.limit != null && m.used != null && m.used > m.limit &&
                            <p className='text-xs text-ui-muted'>
                                Existing instances count toward this limit. New instances are blocked until you have capacity.</p>}
                        {expected != null && m.limit != null && <div className='flex flex-wrap justify-between gap-2 text-xs text-ui-muted'>
                            <span>Projected at reset · {format(m.key,expected)}</span>
                            {expected > m.limit && <Link className='text-ui-text'
                                href='/pricing'>Compare plans for {format(m.key,expected)} {labels[m.key]} ↗</Link>}
                        </div>}
                    </div>}) : <p role='status' className='py-4 text-sm text-ui-muted'>No metered usage to report yet.</p>}</div>
                <BillingControls data={data} refresh={refresh}/>
                <Activity data={data} compact/>
                {children}</>}
    </section>
}
