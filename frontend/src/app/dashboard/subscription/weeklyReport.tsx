import { useState } from 'react'
import Link from 'next/link'
import { CalendarPlus, ChevronLeft, ChevronRight, Trophy } from 'lucide-react'
import { Chart, date, number } from './usageChart'
import { comparePackage } from './forecast'
import { packageId } from '../../pricing/estimate'
import type { UsageData } from './usage'
import { reminder, weekly } from './weekly'

function saveReminder(chat?: string) {
    const file = new Blob([reminder(chat)],{type:'text/calendar;charset=utf-8'})
    const link = document.createElement('a')
    link.href = URL.createObjectURL(file)
    link.download = chat ? 'resume-project.ics' : 'weekly-review.ics'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}

export function WeeklyReport({data}: {data: UsageData}) {
    const [offset,setOffset] = useState(0)
    const report = weekly(data,offset)
    const {days,counts,completed,tools,browser,tests,milestone,top,chats} = report
    const pkg = data.packageSubscription
    const limits = data.entitlements?.find(e=>e.planId===packageId)?.quotas
    const savings = !offset && pkg?.active && limits && comparePackage(limits,pkg.monthlyNok,data.quotas)
    return <section className='grid gap-4 py-5 text-sm' aria-label='Weekly activity'>
        <div className='flex items-center justify-between'>
            <h2 className='font-semibold'>{date(days[0])} – {date(days[6])} UTC</h2>
            <div className='flex'>
                <button className='p-2 disabled:opacity-30' disabled={offset===3} aria-label='Previous week'
                    onClick={()=>setOffset(offset+1)}><ChevronLeft size={16}/></button>
                <button className='p-2 disabled:opacity-30' disabled={!offset} aria-label='Next week'
                    onClick={()=>setOffset(offset-1)}><ChevronRight size={16}/></button>
            </div>
        </div>
        {completed || browser || tests ? <>
            {milestone && <p className='flex items-center gap-2'><Trophy size={16} className='text-ui-danger'/>
                {milestone===1?'First AI run this week':number(milestone)+' AI runs reached this week'}</p>}
            {top && <p className='wrap-break-word'>Most active project · {top[0]} ({number(top[1])} AI runs)</p>}
            <dl className='grid grid-cols-2 gap-3 sm:grid-cols-4'>
                {Object.entries({'AI runs':completed,'Tool calls':tools,'Sandbox runs':browser,'New load tests':tests}).map(([name,value])=>
                    <div key={name}><dt className='text-xs text-ui-muted'>{name}</dt><dd className='text-xl'>{number(value)}</dd></div>)}
            </dl>
            {counts.some(Boolean) && <Chart title='Completed AI runs' days={days} series={[{label:'Runs',values:counts}]}/>}
        </> : <p className='text-ui-muted'>No recorded activity for this week.</p>}
        {savings && <Link href='/subscription' className='border-t border-ui-border pt-4'>
            Review estimated savings of {number(savings.saving)} kr/month on your current plan ↗</Link>}
        {!!chats.length && <details className='border-t border-ui-border pt-4'>
            <summary className='cursor-pointer'>Continue a project</summary>
            <p className='py-3 text-xs text-ui-muted'>Open a recent conversation or import a calendar reminder for 24 hours from now.</p>
            {chats.map(([id,title])=><div className='flex items-center justify-between gap-2 py-2' key={id}>
                <Link className='truncate' href={'/ai/'+encodeURIComponent(id)}>{title || 'Untitled'}</Link>
                <button className='flex shrink-0 items-center gap-2 rounded-lg bg-ui-panel p-2 text-xs'
                    aria-label={'Download a reminder for '+title} onClick={()=>saveReminder(id)}>
                    <CalendarPlus size={14}/>Remind me</button>
            </div>)}
        </details>}
        <button className='flex w-fit items-center gap-2 text-xs text-ui-muted' onClick={()=>saveReminder()}>
            <CalendarPlus size={15}/>Download weekly calendar reminder (.ics)</button>
    </section>
}
