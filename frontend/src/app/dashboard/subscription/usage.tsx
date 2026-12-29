'use client'

import { useEffect, useState } from 'react'
import { ArrowUpRight, RefreshCw } from 'lucide-react'
import Link from 'next/link'

type Meter = { key: string, limit: number | null, used: number | null, remaining: number | null, resetsAt?: string }
type Point = { day: string, key: string, amount: number }
export type UsageData = { quotas: Meter[], history: Point[] }
const labels: Record<string,string> = {
    aiRuns: 'Completed AI runs', browserRuns: 'Sandbox activity', newTests: 'New load tests',
    aiTokens: 'AI tokens', logBytes: 'Logs', checks: 'Load tests', browser: 'Sandbox runs', compute: 'VMs & containers',
    searchesPerDay: 'Intelligence searches', watchTerms: 'Watch terms', monitoredTargets: 'Scanner targets', seats: 'Seats',
}
const series = ['aiRuns','browserRuns','newTests','aiTokens','searchesPerDay','browser','checks','logBytes']
const tab = 'rounded-lg px-3 py-2 text-sm text-ui-muted aria-pressed:bg-ui-raised aria-pressed:text-ui-text'
const date = (day: string) => new Date(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
function format(key: string, value: number) {
    if (key !== 'logBytes') return value.toLocaleString('en-US')
    if (value < 1000) return value + ' B'
    const i = Math.min(3,Math.floor(Math.log10(value)/3))
    return (value / 1000 ** i).toLocaleString('en-US', { maximumFractionDigits: 2 }) + [' B',' KB',' MB',' GB'][i]
}

function Activity({ history }: { history: Point[] }) {
    const [days, setDays] = useState(7)
    const [metric, select] = useState(history.at(-1)?.key || 'aiTokens')
    const [focus, inspect] = useState('')
    const points = Array.from({ length: days }, (_, i) => {
        const day = new Date(Date.now() - (days-1-i)*86400000).toISOString().slice(0,10)
        return { day, value: history.find(p => p.day === day && p.key === metric)?.amount }
    })
    const total = points.reduce((sum, point) => sum + (point.value ?? 0), 0)
    const peak = Math.max(1,...points.map(p => p.value || 0))
    const selected = points.find(p => p.day === focus)
    return <section className='grid gap-5 py-6'>
        <div className='flex flex-wrap items-center justify-between gap-3'>
            <select aria-label='Usage metric' className='rounded-lg border border-ui-border bg-ui-panel p-2 text-sm'
                value={metric} onChange={event => { select(event.target.value); inspect('') }}>
                {series.map(key => <option key={key} value={key}>{labels[key]}</option>)}
            </select>
            <div>{[7,30].map(n => <button key={n} className={tab} aria-pressed={days===n} onClick={() => { setDays(n); inspect('') }}>{n} days</button>)}</div>
        </div>
        <div aria-live='polite'>
            <p className='text-sm text-ui-muted'>{selected ? date(selected.day) : date(points[0].day) + ' – today'} · UTC</p>
            <p className='mt-1 text-3xl font-medium tabular-nums'>{selected ? selected.value == null ? 'No reading' : format(metric,selected.value) : format(metric,total)}</p>
        </div>
        {total > 0 ? <div>
            <div className='relative flex h-48 border-y border-ui-border'>
                {[25,50,75].map(top => <span key={top} className='pointer-events-none absolute w-full border-t border-ui-border/50' style={{ top: top + '%' }} />)}
                {points.map(({day,value}) => <button key={day} onFocus={() => inspect(day)} onClick={() => inspect(day===focus ? '' : day)}
                    onMouseEnter={() => inspect(day)} onMouseLeave={() => inspect('')}
                    aria-label={date(day) + ' ' + (value == null ? 'No reading' : format(metric,value))}
                    className='relative flex flex-1 items-end justify-center hover:bg-ui-raised'>
                    <span className='w-3/4 max-w-12 rounded-t bg-ui-danger' style={{ height: value ? Math.max(1,100*value/peak)+'%' : 0, opacity: !focus || focus===day ? 1 : 0.5 }} />
                </button>)}
            </div>
            <div className='mt-2 flex justify-between text-xs text-ui-muted'><span>{date(points[0].day)}</span><span>Today</span></div>
        </div> : <p className='border-y border-ui-border py-10 text-center text-sm text-ui-muted'>No recorded usage for this period.</p>}
        <details><summary className='cursor-pointer py-2 text-sm'>Daily breakdown</summary>
            {points.slice().reverse().map(p => <div key={p.day} className='flex justify-between border-t border-ui-border py-3 text-sm'>
                <span>{date(p.day)}</span><span>{p.value == null ? '—' : format(metric,p.value)}</span>
            </div>)}
        </details>
        <p className='text-xs text-ui-muted'>History starts when metering was enabled. A dash means no reading was recorded.</p>
    </section>
}

export default function Usage({ data, refresh }: { data: UsageData | null, refresh: () => void }) {
    const [analytics,setAnalytics] = useState(false)
    useEffect(() => {
        const update = () => setAnalytics(new URLSearchParams(location.search).get('view') === 'analytics')
        update()
        window.addEventListener('popstate',update)
        return () => window.removeEventListener('popstate',update)
    }, [])
    return <section className='mx-auto w-full max-w-4xl py-6 text-ui-text'>
        <div className='flex items-center justify-between gap-2'>
            <h1 className='text-3xl font-medium tracking-tight'>Usage & billing</h1>
            <button onClick={refresh} aria-label='Refresh usage' className='rounded-full p-3 hover:bg-ui-raised'><RefreshCw size={16} /></button>
        </div>
        <nav className='mt-6 flex items-center gap-1 border-b border-ui-border pb-4'>
            {['Overview','Analytics'].map((title,i) => <button key={title} className={tab} aria-pressed={analytics===Boolean(i)}
                onClick={() => {
                    window.history.pushState(null,'',i ? '?view=analytics' : location.pathname)
                    setAnalytics(Boolean(i))
                }}>{title}</button>)}
            <Link href='/pricing' className='ml-auto flex items-center gap-1 text-sm'>Plans <ArrowUpRight size={14}/></Link>
        </nav>
        {!data ? <p className='py-6 text-sm text-ui-muted'>Usage unavailable. Sign in or refresh to try again.</p>
            : analytics ? <Activity history={data.history || []} />
                : data.quotas.map(m => <div key={m.key} className='grid gap-2 border-b border-ui-border py-4 text-sm'>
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
                </div>)}
    </section>
}
