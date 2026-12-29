'use client'

import { useState } from 'react'
import { Activity, Boxes, CodeXml, Globe, LockKeyhole, Terminal } from 'lucide-react'
import type { Tool } from './homepageTools'
import { Workspace, Compute, LoadChart } from './projectExamples'
import { LogStream, Sandbox, Password } from './securityExamples'
import styles from './productDemo.module.css'

const examples = {
    workspaces: [CodeXml, 'fjord-bakery / cart.tsx', ['Preview', 'AI edit', 'Tests'], Workspace],
    compute: [Boxes, 'Deployment planner', ['Virtual machine', 'Container'], Compute],
    testing: [Activity, 'GET /menu', ['10 users', '50 users', '100 users'], LoadChart],
    logs: [Terminal, 'web-01 / bakery', ['All requests', 'Errors', 'Slow'], LogStream],
    sandbox: [Globe, 'Isolated browser', ['Redirects', 'Page', 'Network'], Sandbox],
    passwords: [LockKeyhole, 'Breach lookup', ['Known leak', 'No match'], Password],
} as const

export default function ProductDemo({ tool }: { tool: Tool }) {
    const [view, select] = useState(tool === 'testing' ? 2 : 0)
    const [Icon, title, labels, Example] = examples[tool]
    return (
        <div className={styles.demo} role='group' aria-label={title + ' example'}>
            <div className={styles.heading}>
                <Icon size={17} className='text-ui-danger' aria-hidden />
                <span className='min-w-0 truncate'>{title}</span>
                <span className='ml-auto text-xs text-ui-muted'>Example</span>
            </div>
            <div className={styles.body} key={view}>
                <Example view={view} />
            </div>
            <div className={styles.controls}>
                {labels.map((label, i) => (
                    <button key={label} type='button' aria-pressed={i === view} onClick={() => select(i)}>{label}</button>
                ))}
            </div>
        </div>
    )
}
