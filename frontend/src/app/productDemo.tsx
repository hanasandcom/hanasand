'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Pause, Play, Terminal } from 'lucide-react'
import type { Tool } from './homepageTools'
import { Workspace, Compute, LoadChart } from './projectExamples'
import { Sandbox, Password } from './securityExamples'
import DemoPrompt from './demoPrompt'
import HomepageLogs from './homepageLogs'
import styles from './productDemo.module.css'

const examples = {
    workspaces: ['cart.tsx', ['AI edit', 'Run tests', 'Preview'], Workspace],
    compute: ['web-01', ['Choose host', 'Provision', 'Running'], Compute],
    testing: ['GET /menu', ['1,000 users', '5,000 users', '10,000 users'], LoadChart],
    sandbox: ['Browser lookup', ['Enter URL', 'Browse', 'Report'], Sandbox],
    passwords: ['Password check', ['Enter', 'Search', 'Result'], Password],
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
    const [limit, setLimit] = useState(200)

    const [playing, play] = useState(true)
    const [reduced, reduce] = useState(false)
    const [clock, tick] = useState(0)
    const duration = tool === 'testing' ? 7200 : 5600
    const view = Math.floor(clock / duration) % 3
    const elapsed = clock % duration
    const progress = Math.min(1, elapsed / duration)
    const active = playing && visible
    const [title, steps, Example] = examples[tool === 'logs' ? 'testing' : tool]

    useEffect(() => {
        const media = window.matchMedia('(prefers-reduced-motion: reduce)')
        function update() {
            reduce(media.matches)
            play(!media.matches)
        }
        update()
        media.addEventListener('change', update)
        return () => media.removeEventListener('change', update)
    }, [])

    useEffect(() => {
        if (!active) return
        let last = performance.now()
        const timer = window.setInterval(() => {
            const now = performance.now()
            const delta = Math.min(200, now - last)
            tick(value => value + delta)
            last = now
        }, 60)
        return () => window.clearInterval(timer)
    }, [active])

    function choose(index: number) {
        tick(index * duration)
    }
    const logs = tool === 'logs'
    return <>
        <div>
            {children}
            <DemoPrompt tool={tool} view={view} target={target} limit={limit}
                elapsed={elapsed} animate={active && !reduced} next={() => choose((view + 1) % 3)} />
        </div>
        <div ref={ref} className={styles.demo} role='group' aria-label={logs ? 'Logs feed' : title + ' example'}>
            <div className={styles.heading}>
                <Terminal size={17} className='shrink-0 text-ui-danger' aria-hidden />
                <span className='truncate'>{logs ? 'Logs / throughput' : title}</span>
                <span className='ml-auto text-xs text-ui-muted'>Demo</span>
                <button className='grid size-9 shrink-0 place-items-center rounded-lg hover:bg-ui-panel'
                    aria-label={playing ? 'Pause demo' : 'Play demo'} onClick={() => play(!playing)}>
                    {playing ? <Pause size={16} /> : <Play size={16} />}
                </button>
            </div>
            {logs ? <HomepageLogs visible={active} /> : <>
                <div className={styles.body} data-running={active}
                    onClickCapture={() => {
                        if (tool === 'workspaces' || tool === 'compute') choose(view)
                        else if (tool !== 'testing') play(false)
                    }}>
                    <Example view={view} setTarget={setTarget} limit={limit} setLimit={setLimit}
                        progress={reduced || (!playing && !elapsed) ? 1 : Math.min(1, progress * 1.24)} />
                </div>
                <div role='progressbar' className='sr-only' aria-label={steps[view] + ' progress'}
                    aria-valuenow={Math.round(progress * 100)} />
                <div className={styles.controls}>
                    {steps.map((label, i) => <button key={label} type='button' aria-pressed={i === view}
                        onClick={() => choose(i)}>
                        {i === view && <span className='absolute inset-x-0 top-0 h-0.5 bg-ui-danger/20'>
                            <span className='block h-full origin-left bg-ui-danger' style={{ transform: 'scaleX(' + progress + ')' }} />
                        </span>}
                        {label}
                    </button>)}
                </div>
            </>}
        </div>
    </>
}
