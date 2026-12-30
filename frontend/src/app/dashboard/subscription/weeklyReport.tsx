import { useState } from 'react'
import Link from 'next/link'
import { CalendarPlus, ChevronLeft, ChevronRight, Trophy, Copy, Sparkles } from 'lucide-react'
import { Chart, date, number } from './usageChart'
import { comparePackage } from './forecast'
import { packageId } from '../../pricing/estimate'
import type { UsageData } from './usage'
import { openHomeChat } from '@/components/header/homeChat'
import { reminder, weekly, weeklyPrompt, nextStep } from './weekly'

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
    const [limit,setLimit] = useState(3)
    const [status,setStatus] = useState('')
    function changeWeek(value: number) {
        setLimit(3)
        setStatus('')
        setOffset(value)
    }
    const now = Date.now()
    const report = weekly(data,offset,now)
    const prior = offset<3 ? weekly(data,offset+1,now) : undefined
    const prompt = weeklyPrompt(report,prior)
    const step = !offset && nextStep(data,report,prior)
    const lead = report.platforms[0]
    async function copy(id: string) {
        const href = 'https://hanasand.com/ai/'+encodeURIComponent(id)
        try {
            await navigator.clipboard.writeText(href)
            setStatus('Link copied. Sign in with the same account on your other device.')
        } catch { setStatus('Copy the conversation link manually from its title.') }
    }
    const {days,counts,completed,tools,browser,tests,milestone,top,chats} = report
    const pkg = data.packageSubscription
    const limits = data.entitlements?.find(e=>e.planId===packageId)?.quotas
    const savings = !offset && pkg?.active && limits && comparePackage(limits,pkg.monthlyNok,data.quotas)
    return <section className='grid gap-4 py-5 text-sm' aria-label='Weekly activity'>
        <div className='flex items-center justify-between'>
            <h2 className='font-semibold'>{date(days[0])} – {date(days[6])} UTC</h2>
            <div className='flex'>
                <button className='p-2 disabled:opacity-30' disabled={offset===3} aria-label='Previous week'
                    onClick={()=>changeWeek(offset+1)}><ChevronLeft size={16}/></button>
                <button className='p-2 disabled:opacity-30' disabled={!offset} aria-label='Next week'
                    onClick={()=>changeWeek(offset-1)}><ChevronRight size={16}/></button>
            </div>
        </div>
        {completed || browser || tests ? <>
            {report.tokens>0 && <p className='leading-relaxed'>
                {number(report.tokens)} AI tokens
                {lead && lead[0]!=='Unknown' && ' · '+lead[0]+' accounted for '+number(lead[1])}
                {prior && prior.tokens>0 && <span className='block text-xs text-ui-muted'>
                    Previous seven days · {number(prior.tokens)} tokens</span>}
            </p>}
            {milestone && <p className='flex items-center gap-2'><Trophy size={16} className='text-ui-danger'/>
                {milestone===1?'First AI run this week':number(milestone)+' AI runs reached this week'}</p>}
            {top && <p className='wrap-break-word'>Most active project · {top[0]} ({number(top[1])} AI runs)</p>}
            <dl className='grid grid-cols-2 gap-3 sm:grid-cols-4'>
                {Object.entries({'AI runs':completed,'Tool calls':tools,'Sandbox runs':browser,'New load tests':tests}).map(([name,value])=>
                    <div key={name}><dt className='text-xs text-ui-muted'>{name}</dt><dd className='text-xl'>{number(value)}</dd></div>)}
            </dl>
            <details className='text-xs' key={offset}>
                <summary className='flex cursor-pointer items-center gap-2 py-1'><Sparkles size={14}/>Review AI summary request</summary>
                <p className='my-3 whitespace-pre-line leading-relaxed text-ui-muted'>{prompt}</p>
                <button className='rounded-lg bg-ui-panel px-3 py-2' onClick={()=>openHomeChat(prompt)}>Send to Hanasand AI</button>
            </details>
            {step && <Link className='text-sm' href={step.href}>{step.text} ↗</Link>}
            {counts.some(Boolean) && <Chart title='Completed AI runs' days={days} series={[{label:'Runs',values:counts}]}/>}
        </> : <p className='text-ui-muted'>No recorded activity for this week.</p>}
        {savings && <Link href='/subscription' className='border-t border-ui-border pt-4'>
            Review estimated savings of {number(savings.saving)} kr/month on your current plan ↗</Link>}
        {!!chats.length && <section className='min-w-0 border-t border-ui-border pt-4' key={'recent'+offset}>
            <h3 className='font-semibold'>Continue a project</h3>
            <p className='py-2 text-xs text-ui-muted'>Open here, copy a link for another device or add a reminder for tomorrow.</p>
            <p role='status' className='text-xs text-ui-muted'>{status}</p>
            {chats.slice(0,limit).map(([id,title])=>{
                const last = report.recent.get(id)!
                return <div key={id} className='flex items-center justify-between gap-2 py-2'>
                    <Link className='min-w-0 truncate' href={'/ai/'+encodeURIComponent(id)}>
                        {title || 'Untitled'}
                        <span className='block truncate text-xs text-ui-muted'>
                            {[last.project,last.platform==='Unknown'?'':last.platform,date(last.day)].filter(Boolean).join(' · ')}</span>
                    </Link>
                    <button className='shrink-0 p-2' title='Copy conversation link'
                        aria-label={'Copy link for '+title} onClick={()=>void copy(id)}><Copy size={15}/></button>
                    <button className='shrink-0 p-2' title='Download calendar reminder'
                        aria-label={'Download a reminder for '+title} onClick={()=>saveReminder(id)}><CalendarPlus size={15}/></button>
                </div>
            })}
            {chats.length>limit && <button className='text-xs' onClick={()=>setLimit(limit+5)}>Show more conversations</button>}
        </section>}
        <button className='flex w-fit items-center gap-2 text-xs text-ui-muted' onClick={()=>saveReminder()}>
            <CalendarPlus size={15}/>Download weekly calendar reminder (.ics)</button>
    </section>
}
