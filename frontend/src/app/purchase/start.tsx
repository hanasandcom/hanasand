'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowRight, Sparkles, ChevronLeft, LayoutDashboard, Store, Activity } from 'lucide-react'
import AICommandShortcut from '@/components/header/aiCommandShortcut'
import { goals, templates } from './goals'

export default function Start({ goalId, organization }: { goalId: string, organization: boolean }) {
    const [draft, setDraft] = useState('')

    const [idea, setIdea] = useState('')
    const goal = goals.find(item => item.id === goalId)
    if (!goal) return null
    const destination = organization && goal.id !== 'monitor'
        ? { href: '/deployments', action: 'Organization deployments' }
        : goal
    const icons = [Store, LayoutDashboard, Activity]
    return <section className='mb-7 grid min-w-0 grid-cols-1 gap-4'>
        <h1 className='text-3xl font-semibold tracking-tight'>{goal.id === 'build' && !draft ? 'What do you want to build?' : goal.title}</h1>
        {draft ? <>
            <div className='flex flex-wrap items-center justify-between gap-2 text-xs text-ui-muted'>
                <button type='button' className='flex min-h-9 items-center gap-1 hover:text-ui-text'
                    aria-expanded={true} onClick={() => { setDraft('') }}>
                    <ChevronLeft size={15}/>Back to setup
                </button>
                <span className='flex items-center gap-1.5'><Sparkles size={14} className='text-ui-primary'/>Hanasand AI</span>
            </div>
            <div className='relative min-w-0'>
                <AICommandShortcut setup isAuthenticated query={draft} submit={false} fullscreen={false} onSubmitted={() => undefined}/>
            </div>
        </> : <>
            {goal.id === 'build' ? <div className='grid gap-3'>
                <form className='flex items-end gap-2 rounded-2xl border border-ui-border bg-ui-panel p-3'
                    onSubmit={event => {
                        event.preventDefault()
                        if (idea.trim()) setDraft(idea.trim() + '\nBuild a working Next.js preview. Return complete files with path comments.')
                    }}>
                    <textarea className='min-w-0 flex-1 resize-y bg-transparent p-1 text-sm' rows={3}
                        aria-label='App idea' placeholder='A bakery menu with a shopping cart and pickup times…'
                        value={idea} onChange={event => setIdea(event.target.value)}/>
                    <button disabled={!idea.trim()} className='rounded-xl bg-ui-text px-4 py-2 text-sm text-ui-canvas disabled:opacity-40'>
                        Review prompt
                    </button>
                </form>
                <p className='text-xs leading-5 text-ui-muted'>Edit simple pages in your browser for free.
                    Server previews use one of three included personal instances.
                    They sleep when idle and stay yours until you delete them.</p>
            </div> :
                <button type='button' className='group flex min-h-12 w-full items-center
                gap-3 rounded-xl border border-ui-border px-4 py-3 text-left text-sm hover:bg-ui-panel'
                onClick={() => setDraft(goal.prompt)}>
                    <Sparkles className='size-4 shrink-0 text-ui-primary'/>Plan it with Hanasand AI
                    <ArrowRight className='ml-auto size-4 shrink-0 text-ui-muted'/>
                </button>}
            {goal.id === 'build' && <div>
                <h2 className='mb-1 text-xs font-medium text-ui-muted'>Start from an example</h2>
                <button type='button' className='flex min-h-11 w-full items-center gap-3 border-b border-ui-border text-sm'
                    onClick={() => setDraft([
                        'Build a Next.js server clock. Return only two short fenced blocks with these first-line comments.',
                        '// app/page.jsx then "use client" and a button fetching /api/time to display time. Inline styles.',
                        '// app/api/time/route.js exports GET returning Response.json({time:new Date().toISOString()}).',
                        'No tools, other packages or scaffolding.',
                    ].join(' '))}>
                    <Activity className='size-4 text-ui-muted'/>Full-stack server clock
                    <ArrowRight className='ml-auto size-4 text-ui-muted'/>
                </button>
                {templates.map(([name, prompt], index) => {
                    const Icon = icons[index]
                    return <button type='button' key={name} className='flex min-h-11 w-full items-center
                        gap-3 border-b border-ui-border py-2 text-left text-sm hover:text-ui-primary'
                    onClick={() => setDraft([
                        prompt,
                        'Return only one concise Next.js app/page.jsx in a jsx code block.',
                        'Start with "use client" and export default function Page. React only, inline styles.',
                        'Aim for 500 tokens. No tools, scaffolding or deployment.',
                    ].join(' '))}>
                        <Icon className='size-4 shrink-0 text-ui-muted'/>{name}
                        <ArrowRight className='ml-auto size-4 shrink-0 text-ui-muted'/>
                    </button>
                })}
            </div>}
        </>}
        <Link href={destination.href}
            className='inline-flex min-h-10 w-fit items-center gap-2 text-sm font-medium hover:underline'>
            {destination.action}<ArrowRight size={15} className='text-ui-muted'/></Link>
    </section>
}
