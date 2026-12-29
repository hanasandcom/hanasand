'use client'

import { useEffect, useState } from 'react'
import { ArrowUpRight, RefreshCw } from 'lucide-react'
import { useId } from 'react'
import { Rectangle, type BarShapeProps, Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import Link from 'next/link'

type Meter = { key: string, limit: number | null, used: number | null, remaining: number | null, resetsAt?: string }
type Point = { day: string, key: string, amount: number }
type Run = { day: string, model: string, platform: string, input: number, output: number, tools: number, title: string, chat: string }
type Message = {day: string, model: string, platform: string, messages: number}
export type UsageData = { runs?: Run[], messages?: Message[], quotas: Meter[], history: Point[] }
const labels: Record<string,string> = {
    aiRuns: 'Completed AI runs', browserRuns: 'Sandbox activity', newTests: 'New load tests',
    aiTokens: 'AI tokens', logBytes: 'Logs', checks: 'Load tests', browser: 'Sandbox runs', compute: 'VMs & containers',
    searchesPerDay: 'Intelligence searches', watchTerms: 'Watch terms', monitoredTargets: 'Scanner targets', seats: 'Seats',
}
const tab = 'rounded-lg px-3 py-2 text-sm text-ui-muted aria-pressed:bg-ui-raised aria-pressed:text-ui-text'
const date = (day: string) => new Date(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
function format(key: string, value: number) {
    if (key !== 'logBytes') return value.toLocaleString('en-US')
    if (value < 1000) return value + ' B'
    const i = Math.min(3,Math.floor(Math.log10(value)/3))
    return (value / 1000 ** i).toLocaleString('en-US', { maximumFractionDigits: 2 }) + [' B',' KB',' MB',' GB'][i]
}

const palette = ['#e46c75','#83b5e8','#e2aa64','#a49ae6','#68bcad']
const sum = (values: number[]) => values.reduce((a,b)=>a+b,0)
const number = (v: number) => v.toLocaleString('en-US')
type Series = { label: string, values: number[] }
function Chart({title,days,series,line=false}: {title: string, days: string[],series: Series[],line?: boolean}) {
    const id = useId().replace(/:/g,'')
    const rows = days.map((day,i)=>({day,...Object.fromEntries(series.map(({values},j)=>['v'+j,values[i]]))}))
    const total = sum(series.map(s=>sum(s.values)))
    return <section className='min-w-0 border-t border-ui-border py-6'>
        <h2 className='text-sm text-ui-muted'>{title}</h2>
        <p className='mt-1 text-2xl font-semibold tabular-nums'>{number(total)}</p>
        {!total ? <p className='py-5 text-sm text-ui-muted'>No activity recorded for this period</p> : <>
            <div className='mt-5 h-48 sm:h-56 text-xs text-ui-muted'>
                <ResponsiveContainer width='100%' height='100%'>
                    <ComposedChart data={rows} margin={{top:8,right:12,left:0,bottom:0}}>
                        <defs>{palette.map((color,i)=><linearGradient key={i} id={id+i} x2='0%' y2='100%'>
                            <stop stopColor={color}/><stop offset='100%' stopColor={color} stopOpacity={0.68}/>
                        </linearGradient>)}</defs>
                        <CartesianGrid vertical={false} stroke='currentColor' strokeDasharray='3 5' strokeOpacity={0.16}/>
                        <XAxis dataKey='day' tickMargin={8} tickFormatter={date} axisLine={false} tickLine={false} tick={{fill:'currentColor'}} minTickGap={24}/>
                        <YAxis width={46} axisLine={false} tickLine={false} allowDecimals={false} tick={{fill:'currentColor'}}
                            tickFormatter={n=>Intl.NumberFormat('en',{notation:'compact'}).format(n)}/>
                        <Tooltip labelFormatter={v=>date(String(v))} formatter={v=>number(Number(v))} cursor={{fill:'currentColor',opacity:0.055}}
                            contentStyle={{background:'var(--ui-panel)',border:'1px solid var(--ui-border)',borderRadius:12,boxShadow:'0 6px 24px #0003',fontVariantNumeric:'tabular-nums'}}/>
                        {series.map(({label},i)=>line
                            ? <Line key={i} name={label} dataKey={'v'+i} stroke={palette[i]} type='monotoneX' strokeLinecap='round' strokeWidth={2.5} dot={false} activeDot={{r:4}} isAnimationActive={false}/>
                            : <Bar key={i} name={label} dataKey={'v'+i} stackId='a' fill={palette[i]} maxBarSize={32} isAnimationActive={false}
                                shape={({x,y,width,height,index}: BarShapeProps)=>{
                                    const top = !series.slice(i+1).some(s=>s.values[index]>0)
                                    const radius = top ? Math.min(7,width/2,height/2) : 0
                                    return <Rectangle x={x} y={y} width={width} height={height}
                                        radius={[radius,radius,0,0]} fill={'url(#'+id+i+')'}/>
                                }}/>)}
                    </ComposedChart>
                </ResponsiveContainer>
            </div>
            <div className='mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs'>
                {series.map(({label,values},i)=><span className='flex items-center gap-2' key={i}>
                    <span className='size-2 rounded-full' style={{background:palette[i]}}/>{label}
                    <span className='text-ui-muted'>{number(sum(values))} · {Math.round(100*sum(values)/total)}%</span>
                </span>)}
            </div>
        </>}
    </section>
}

function Activity({data,compact=false}: {data: UsageData,compact?: boolean}) {
    const [period,setPeriod] = useState(compact?30:7)
    const [group,setGroup] = useState<'model'|'platform'>('model')
    const [metric,setMetric] = useState('')
    const days = Array.from({length:period},(_,i)=>new Date(Date.now()-(period-1-i)*86400000).toISOString().slice(0,10))
    const runs = (data.runs || []).filter(r=>days.includes(r.day))
    const messages = (data.messages || []).filter(r=>days.includes(r.day))
    const tokens = (r: Run)=>Number(r.input)+Number(r.output)
    const byDay = <T extends {day: string},>(items: T[],get: (r: T) => number)=>days.map(day=>sum(items.filter(r=>r.day===day).map(get)))
    function grouped<T extends {model: string, platform: string,day: string}>(items: T[],get: (r: T) => number) {
        const platforms = ['Web','Desktop','Mobile','CLI']
        const label = (r: T) => group==='model' ? r.model : platforms.includes(r.platform) ? r.platform : 'Unknown'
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
    const history = data.history || []
    const keys = [...new Set(history.map(p=>p.key))]
    const selected = keys.includes(metric)?metric:keys[0]
    const chart = <Chart title={compact?'Recent AI tokens':'AI token usage'} days={days} series={compact?[
        {label:'Input',values:byDay(runs,r=>Number(r.input))},{label:'Output',values:byDay(runs,r=>Number(r.output))}
    ]:grouped(runs,tokens)}/>
    if (compact) return chart
    return <>
        <div className='flex flex-wrap items-center justify-between gap-2 py-4 text-xs text-ui-muted'>
            {date(days[0])} – {date(days[period-1])} UTC
            <div className='rounded-xl bg-ui-panel p-1'>{[7,30].map(n=><button key={n} className={tab} aria-pressed={period===n} onClick={()=>setPeriod(n)}>{n} days</button>)}</div>
        </div>
        <div className='mb-4 flex w-fit rounded-xl bg-ui-panel p-1' role='group' aria-label='Group AI usage'>
            {(['model','platform'] as const).map(key=><button key={key} className={tab} aria-pressed={group===key}
                onClick={()=>setGroup(key)}>{key==='model'?'By model':'By platform'}</button>)}
        </div>
        {group==='platform' && [...runs,...messages].some(r=>!r.platform || r.platform==='Unknown') &&
            <p className='mb-4 text-xs text-ui-muted'>Unknown includes activity recorded before platform tracking began.</p>}
        {chart}
        {!!chats.size && <section className='border-t border-ui-border py-5 text-sm'>
            <h2 className='mb-3 font-semibold'>Top conversations</h2>
            {[...chats].sort((a,b)=>b[1].total-a[1].total).slice(0,5).map(([id,c])=><details key={id}>
                <summary className='flex cursor-pointer justify-between gap-4 py-2'><span className='truncate'>{c.title}</span><span className='shrink-0 text-ui-muted'>{number(c.total)} tokens</span></summary>
                <div className='grid gap-2 rounded-lg bg-ui-panel p-3 text-xs'>{grouped(runs.filter(r=>r.chat===id),tokens).map(s=><p key={s.label}>{s.label} · {number(sum(s.values))}</p>)}
                    <Link href={'/ai/'+encodeURIComponent(id)}>Open conversation ↗</Link></div>
            </details>)}
        </section>}
        {runs.length>0 && <section className='border-t border-ui-border py-5 text-sm'>
            <h2 className='mb-3 font-semibold'>Usage by week</h2>
            {Array.from({length:Math.ceil(days.length/7)},(_,i)=>{
                const end = days.length-i*7
                const week = days.slice(Math.max(0,end-7),end)
                const group = runs.filter(r=>week.includes(r.day))
                if (!group.length) return null
                return <details key={end}>
                    <summary className='flex cursor-pointer justify-between py-2'>{date(week[0])} – {date(week[week.length-1])}
                        <span className='text-ui-muted'>{number(sum(group.map(tokens)))} tokens</span></summary>
                    <div className='rounded-lg bg-ui-panel p-3 text-xs'>{group.length} runs · {number(sum(group.map(r=>Number(r.tools))))} tool calls</div>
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
        {!data ? <p className='py-6 text-sm text-ui-muted'>Usage unavailable. Sign in or refresh to try again.</p>
            : analytics ? <Activity data={data} />
                : <>{plan}<div className='mb-6'>{data.quotas.filter(m=>m.limit!=null || m.used).map(m => <div key={m.key} className='grid gap-2 border-b border-ui-border py-4 text-sm'>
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
                </div>)}</div>
                <Activity data={data} compact/>
                {children}</>}
    </section>
}
