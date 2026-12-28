'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Download, GitFork, Monitor, Server, Terminal } from 'lucide-react'
import Command from './download/command'

const examples = [
    {
        label: 'VMs', icon: Monitor, prompt: 'List my VMs and show where they run.',
        columns: ['Virtual machine', 'Host', 'State'],
        rows: [['web-01', 'oslo-01', 'Running'], ['worker-02', 'oslo-02', 'Running'], ['staging', 'oslo-01', 'Stopped']],
    },
    {
        label: 'Hosts', icon: Server, prompt: 'List my hosts and compare CPU usage.',
        columns: ['Host', 'VMs', 'CPU usage'],
        rows: [['oslo-01', '2', '24%'], ['oslo-02', '1', '68%'], ['bergen-01', '0', '4%']],
    },
    {
        label: 'Subagents', icon: GitFork, prompt: 'Use two subagents to check why worker-02 is busy.',
        columns: ['Subagent', 'Task', 'Result'],
        rows: [['Agent 1', 'Check logs', 'Build started'], ['Agent 2', 'Check CPU', '68% in use']],
        summary: 'The CPU spike started when the build began.',
    },
]

export default function HomepageAI() {
    const [selected, setSelected] = useState(0)
    const example = examples[selected]
    return (
        <section aria-labelledby='home-ai-title' className='border-b border-ui-border'>
            <div className='home-wrap grid items-center gap-8 px-5 py-10 md:px-10 lg:grid-cols-2 lg:gap-12 lg:px-16 lg:py-16'>
                <div className='min-w-0'>
                    <h1 id='home-ai-title' className='text-5xl font-medium tracking-[-0.055em] md:text-6xl'>Hanasand AI</h1>
                    <p className='mt-4 max-w-lg text-lg leading-7 text-ui-muted'>
                        See where your VMs run, check host load, and send subagents to investigate in parallel.
                    </p>
                    <p className='mt-7 text-sm font-medium'>Install the CLI on macOS or Linux</p>
                    <Command command='curl -fsSL https://hanasand.com/install.sh | sh' />
                    <Link href='/download' className='home-search-button mt-5 inline-flex min-h-12 items-center gap-2 rounded-full px-5 text-sm font-semibold'>
                        <Download size={17} aria-hidden /> Download the app
                    </Link>
                </div>
                <div className='min-w-0 overflow-hidden rounded-2xl border border-ui-border bg-ui-panel'>
                    <div className='flex items-center gap-2 border-b border-ui-border px-5 py-4 text-sm text-ui-muted'>
                        <Terminal size={17} aria-hidden /> Interactive demo
                        <span className='ml-auto text-xs'>Sample data</span>
                    </div>
                    <div className='p-4 sm:p-6'>
                        <div role='group' aria-label='Demo examples' className='flex flex-wrap gap-1'>
                            {examples.map(({ label, icon: Icon }, index) => (
                                <button key={label} type='button' aria-pressed={selected === index} onClick={() => setSelected(index)}
                                    className='inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm text-ui-muted hover:text-ui-text aria-pressed:bg-ui-raised aria-pressed:text-ui-text sm:px-4'>
                                    <Icon size={15} aria-hidden /> {label}
                                </button>
                            ))}
                        </div>
                        <div aria-live='polite' aria-atomic='true' className='mt-5 min-h-52'>
                            <p className='flex gap-2 font-mono text-sm leading-6'><span aria-hidden className='text-ui-muted'>&gt;</span>{example.prompt}</p>
                            <table aria-label={example.label} className='mt-4 w-full text-left text-xs sm:text-sm'>
                                <thead><tr>{example.columns.map(column => (
                                    <th key={column} scope='col' className='pb-2 font-normal text-ui-muted last:text-right'>{column}</th>
                                ))}</tr></thead>
                                <tbody>{example.rows.map(row => (
                                    <tr key={row[0]} className='border-t border-ui-border'>
                                        {row.map((value, index) => <td key={index} className='py-2.5 tabular-nums last:text-right'>{value}</td>)}
                                    </tr>
                                ))}</tbody>
                            </table>
                            {'summary' in example && <p className='mt-3 text-sm'>{example.summary}</p>}
                        </div>
                    </div>
                </div>
            </div>
        </section>
    )
}
