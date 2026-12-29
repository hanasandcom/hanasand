'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowUp, Pause, Play, RotateCcw, Terminal } from 'lucide-react'
import type { Tool } from './homepageTools'
import { openHomeChat } from '@/components/header/homeChat'
import { Workspace, Compute, LoadChart } from './projectExamples'
import { Sandbox, Password } from './securityExamples'
import HomepageLogs from './homepageLogs'
import styles from './productDemo.module.css'

const examples = {
    workspaces: ['cart.tsx', 'Add quantity buttons to the bakery cart and test the total at 42 kr each.', ['AI edit', 'Run tests', 'Preview'], Workspace],
    compute: ['web-01', 'Which host has the most RAM left for a 4 GB VM? Oslo has 10 and 4 GB free, Bergen has 14 GB.', ['Choose host', 'Provision', 'Running'], Compute],
    testing: ['GET /menu', 'Compare peak response times of 63, 170 and 348 ms at 10, 50 and 100 users. When do we cross 200 ms?', ['10 users', '50 users', '100 users'], LoadChart],
    sandbox: ['Browser lookup', 'Open https://hanasand.com/ in an isolated browser. Which URL does it land on and what is the page title?', ['Enter URL', 'Browse', 'Report'], Sandbox],
    passwords: ['Password check', 'My password appeared in a leak. What should I do first if I reused it on two accounts?', ['Enter', 'Search', 'Result'], Password],
} as const

function useVisible() {
    const ref = useRef<HTMLDivElement>(null)
    const [visible, setVisible] = useState(false)
    useEffect(() => {
        let inView = false
        function update() { setVisible(inView && !document.hidden) }
        const observer = new IntersectionObserver(([entry]) => {
            inView = entry.intersectionRatio >= 0.35
            update()
        }, { threshold: [0, 0.35] })
        if (ref.current) observer.observe(ref.current)
        document.addEventListener('visibilitychange', update)
        return () => { observer.disconnect(); document.removeEventListener('visibilitychange', update) }
    }, [])
    return { ref, visible }
}

export default function ProductDemo({ tool, children }: { tool: Tool, children: ReactNode }) {
    const { ref, visible } = useVisible()
    const [target, setTarget] = useState('/')
    const logs = tool === 'logs'
    const prompt = logs ? 'How do I narrow down high severity events in Hanasand Logs to a single service?' : examples[tool][1].replace('hanasand.com/', 'hanasand.com' + target)
    const [custom, edit] = useState<string>()
    return (
        <>
            <div>
                {children}
                <form className='mt-4 rounded-xl border border-ui-border bg-ui-panel p-3' onSubmit={event => {
                    event.preventDefault()
                    const text = String(new FormData(event.currentTarget).get('question') || '').trim()
                    if (text) openHomeChat(text)
                }}>
                    <label className='block text-xs font-semibold text-ui-muted'>
                        Ask Hanasand AI
                        <textarea name='question' rows={3} required value={custom ?? prompt} onChange={event => edit(event.target.value)}
                            className='mt-2 block w-full resize-y bg-transparent text-base font-normal leading-6 text-ui-text' />
                    </label>
                    <button className='ml-auto flex min-h-9 items-center gap-2 rounded-lg bg-ui-raised px-3 text-sm font-medium hover:underline'>
                        Send to AI <ArrowUp size={15} aria-hidden />
                    </button>
                </form>
            </div>
            <div ref={ref} className={styles.demo} role='group' aria-label={logs ? 'Logs feed' : examples[tool][0] + ' example'}>
                {logs ? <>
                    <div className={styles.heading}><Terminal size={17} className='text-ui-danger' />Logs / throughput</div>
                    <HomepageLogs visible={visible} />
                </> : <Walkthrough tool={tool} visible={visible} setTarget={setTarget} />}
            </div>
        </>
    )
}

function Walkthrough({ tool, visible, setTarget }: { setTarget: (path: string) => void, tool: Exclude<Tool, 'logs'>, visible: boolean }) {
    const [title, , steps, Example] = examples[tool]
    const [view, select] = useState(0)
    const [playing, play] = useState(true)
    const [run, restart] = useState(0)
    useEffect(() => {
        if (!visible || !playing) return
        if (!run && !view && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            const frame = requestAnimationFrame(() => { select(2); play(false) })
            return () => cancelAnimationFrame(frame)
        }
        const timer = window.setTimeout(() => {
            if (view === 1) play(false)
            select(view + 1)
        }, view === 0 ? 3200 : 2600)
        return () => clearTimeout(timer)
    }, [view, visible, playing, run])
    const active = playing && visible
    return (
        <>
            <div className={styles.heading}>
                <Terminal size={17} className='shrink-0 text-ui-danger' aria-hidden />
                <span className='truncate'>{title}</span>
                <span className='ml-auto text-xs text-ui-muted'>Demo</span>
                <button className='grid size-9 shrink-0 place-items-center rounded-lg hover:bg-ui-panel'
                    aria-label={view === 2 ? 'Replay demo' : playing ? 'Pause demo' : 'Play demo'}
                    onClick={() => {
                        if (view === 2) { restart(run + 1); select(0); play(true) }
                        else play(!playing)
                    }}>
                    {view === 2 ? <RotateCcw size={16} /> : playing ? <Pause size={16} /> : <Play size={16} />}
                </button>
            </div>
            <div className={styles.body} data-running={active} onClickCapture={() => play(false)} onChangeCapture={() => play(false)}>
                <Example view={view} setTarget={setTarget} />
            </div>
            <div className={styles.controls}>
                {steps.map((label, i) => (
                    <button key={label} type='button' aria-pressed={i === view} onClick={() => { play(false); select(i) }}>{label}</button>
                ))}
            </div>
        </>
    )
}
