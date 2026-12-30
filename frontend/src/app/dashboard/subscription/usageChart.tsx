import { useId } from 'react'
import { Rectangle, type BarShapeProps, Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

export function modelLabel(model: string) {
    switch (model) {
        case 'hanasand-inspur': return 'Hanasand AI'
        case 'hanasand': return 'Other AI requests'
        case 'direct': return 'Instant replies'
        default: return model
    }
}

export const date = (day: string) => new Date(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) + (day.includes('T')?' · '+day.slice(11,16):'')
const palette = ['#e46c75','#83b5e8','#e2aa64','#a49ae6','#68bcad']
export const sum = (values: number[]) => values.reduce((a,b)=>a+b,0)
export const number = (v: number) => v.toLocaleString('en-US')
type Series = { label: string, values: number[] }
export function Chart({title,days,series,line=false}: {title: string, days: string[],series: Series[],line?: boolean}) {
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
                            <stop stopColor={color}/><stop offset='100%' stopColor={color} stopOpacity={0.86}/>
                        </linearGradient>)}</defs>
                        <CartesianGrid vertical={false} stroke='currentColor' strokeOpacity={0.10}/>
                        <XAxis dataKey='day' tickMargin={8} tickFormatter={v=>v.includes('T')?v.slice(11,16):date(v)} axisLine={false} tickLine={false} tick={{fill:'currentColor'}} minTickGap={24}/>
                        <YAxis width={46} axisLine={false} tickLine={false} allowDecimals={false} tick={{fill:'currentColor'}}
                            tickFormatter={n=>Intl.NumberFormat('en',{notation:'compact'}).format(n)}/>
                        <Tooltip labelFormatter={v=>date(String(v))} formatter={v=>number(Number(v))} cursor={{fill:'currentColor',opacity:0.04}}
                            contentStyle={{background:'var(--ui-panel)',border:'1px solid var(--ui-border)',borderRadius:12,boxShadow:'0 6px 24px #0003',fontVariantNumeric:'tabular-nums'}}/>
                        {series.map(({label},i)=>line
                            ? <Line key={i} name={label} dataKey={'v'+i} stroke={palette[i]} type='monotoneX' strokeLinecap='round' strokeWidth={2.5} dot={false} activeDot={{r:4}} isAnimationActive={false}/>
                            : <Bar key={i} name={label} dataKey={'v'+i} stackId='a' fill={palette[i]} maxBarSize={12} isAnimationActive={false}
                                shape={({x,y,width,height,index}: BarShapeProps)=>{
                                    const top = !series.slice(i+1).some(s=>s.values[index]>0)
                                    const radius = top ? Math.min(4,width/2,height/2) : 0
                                    return <Rectangle x={x} y={y} width={width} height={height}
                                        radius={[radius,radius,0,0]} fill={'url(#'+id+i+')'}/>
                                }}/>)}
                    </ComposedChart>
                </ResponsiveContainer>
            </div>
            <div className='mt-4 flex flex-wrap gap-x-6 gap-y-3 text-xs tabular-nums'>
                {series.map(({label,values},i)=><span className='inline-flex items-center gap-2' key={i}>
                    <span className='h-3.5 w-1 shrink-0 rounded-full' style={{background:palette[i]}}/>{label}
                    <span className='text-ui-muted'>{number(sum(values))} · {Math.round(100*sum(values)/total)}%</span>
                </span>)}
            </div>
        </>}
    </section>
}

