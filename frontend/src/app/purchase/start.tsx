'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowRight, Check, Sparkles } from 'lucide-react'
import AICommandShortcut from '@/components/header/aiCommandShortcut'
import { goals, templates } from './goals'

export default function Start({ goalId }: { goalId: string }) {
    const [draft, setDraft] = useState('')
    const [sent, setSent] = useState(false)
    const goal = goals.find(item => item.id === goalId)
    if (!goal) return null
    return <section className='mb-9'>
        <h1 className='text-3xl font-bold tracking-tight'>{goal.title}</h1>
        {draft ? <>
            <div className='my-4 flex items-center gap-2 text-sm text-ui-muted'>
                {sent ? <><Check size={16}/>Conversation started</> : 'Review the prompt and send it when you’re ready.'}
            </div>
            <div className='flex h-[min(60dvh,34rem)] flex-col overflow-hidden rounded-xl border border-ui-border'>
                <AICommandShortcut isAuthenticated query={draft} submit={false} fullscreen={false} onSubmitted={() => setSent(true)}/>
            </div>
        </> : <>
            <button className='my-5 flex w-full items-center gap-3 rounded-xl bg-ui-text p-4 text-sm text-ui-canvas'
                onClick={() => setDraft(goal.prompt)}>
                <Sparkles size={16}/>Plan it with Hanasand AI<ArrowRight className='ml-auto' size={16}/>
            </button>
            {goal.id === 'build' && <div className='flex flex-wrap gap-2 text-sm'>
                {templates.map(([name, prompt]) => <button key={name} className='rounded-lg bg-ui-panel px-3 py-2 hover:bg-ui-raised'
                    onClick={() => setDraft(prompt + ' Show me how to test it locally before deploying.')}>{name}</button>)}
            </div>}
        </>}
        <Link href={goal.href} className='mt-5 inline-flex items-center gap-2 text-sm'>{goal.action}<ArrowRight size={16}/></Link>
    </section>
}
