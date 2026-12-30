'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowRight, Check, Sparkles, ChevronLeft, LayoutDashboard, Store, Activity } from 'lucide-react'
import AICommandShortcut from '@/components/header/aiCommandShortcut'
import { goals, templates } from './goals'

export default function Start({ goalId }: { goalId: string }) {
    const [draft, setDraft] = useState('')
    const [sent, setSent] = useState(false)
    const goal = goals.find(item => item.id === goalId)
    if (!goal) return null
    const icons = [Store, LayoutDashboard, Activity]
    return <section className='mb-7 grid min-w-0 grid-cols-1 gap-4'>
        <h1 className='text-2xl font-semibold tracking-tight'>{goal.title}</h1>
        {draft ? <>
            <div className='flex flex-wrap items-center justify-between gap-2 text-xs text-ui-muted'>
                <button type='button' className='flex min-h-9 items-center gap-1 hover:text-ui-text'
                    aria-expanded={true} onClick={() => { setDraft(''); setSent(false) }}>
                    <ChevronLeft size={15}/>Back to setup
                </button>
                <span role='status' className='flex items-center gap-1'>
                    {sent ? <><Check size={15}/>Conversation started</> : 'Review your message before sending.'}
                </span>
            </div>
            <div className='relative isolate h-[clamp(22rem,58dvh,34rem)] min-w-0 overflow-hidden rounded-xl border border-ui-border'>
                <AICommandShortcut isAuthenticated query={draft} submit={false} fullscreen={false} onSubmitted={() => setSent(true)}/>
            </div>
        </> : <>
            <button type='button' className='group flex min-h-12 w-full items-center
                gap-3 rounded-xl border border-ui-border px-4 py-3 text-left text-sm hover:bg-ui-panel'
            onClick={() => setDraft(goal.prompt)}>
                <Sparkles className='size-4 shrink-0 text-ui-primary'/>Plan it with Hanasand AI
                <ArrowRight className='ml-auto size-4 shrink-0 text-ui-muted'/>
            </button>
            {goal.id === 'build' && <div>
                <h2 className='mb-1 text-xs font-medium text-ui-muted'>Start from an example</h2>
                {templates.map(([name, prompt], index) => {
                    const Icon = icons[index]
                    return <button type='button' key={name} className='flex min-h-11 w-full items-center
                        gap-3 border-b border-ui-border py-2 text-left text-sm hover:text-ui-primary'
                    onClick={() => setDraft(prompt + ' Show me how to test it locally before deploying.')}>
                        <Icon className='size-4 shrink-0 text-ui-muted'/>{name}
                        <ArrowRight className='ml-auto size-4 shrink-0 text-ui-muted'/>
                    </button>
                })}
            </div>}
        </>}
        <Link href={goal.href} className='inline-flex min-h-10 w-fit items-center gap-2 text-sm font-medium hover:underline'>
            {goal.action}<ArrowRight size={15}/></Link>
    </section>
}
