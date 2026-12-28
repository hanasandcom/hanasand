'use client'

import { useState } from 'react'
import { openHomeChat } from '@/components/header/homeChat'
import Link from 'next/link'
import { ArrowUp, Download, MessageCircle } from 'lucide-react'
import Command from './download/command'
import HomepageTerminal from './homepageTerminal'

export default function HomepageAI() {
    const [windows, setWindows] = useState(false)
    const command = windows ? 'irm https://hanasand.com/install.ps1 | iex' : 'curl -fsSL https://hanasand.com/install.sh | sh'
    return (
        <section aria-labelledby='home-ai-title' className='border-b border-ui-border'>
            <div className='home-wrap grid items-center gap-8 px-5 py-10 md:px-10 lg:grid-cols-2 lg:gap-12 lg:px-16 lg:py-16'>
                <div className='min-w-0'>
                    <h1 id='home-ai-title' className='text-5xl font-medium tracking-[-0.055em] md:text-6xl'>Hanasand AI</h1>
                    <p className='mt-4 max-w-lg text-lg leading-7 text-ui-muted'>
                        See where your VMs run, check host load, and send subagents to investigate in parallel.
                    </p>
                    <form className='mt-6 max-w-xl' onSubmit={event => {
                        event.preventDefault()
                        openHomeChat(String(new FormData(event.currentTarget).get('prompt') ?? ''))
                    }}>
                        <div className='flex items-center rounded-2xl border border-ui-border bg-ui-panel p-2 pl-4 focus-within:border-ui-primary'>
                            <input name='prompt' aria-label='Ask Hanasand AI' placeholder='Ask Hanasand AI…'
                                className='min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-ui-muted' />
                            <button className='home-search-button grid size-10 place-items-center rounded-full' aria-label='Send message'>
                                <ArrowUp size={20} aria-hidden />
                            </button>
                        </div>
                        <div className='mt-4 flex flex-wrap gap-2 text-sm font-semibold'>
                            <button className='home-search-button inline-flex min-h-12 items-center gap-2 rounded-full px-4'>
                                <MessageCircle size={16} aria-hidden /> Chat now
                            </button>
                            <Link href='/download' className='home-monitor-link inline-flex min-h-12 items-center gap-2 rounded-full border px-4'>
                                <Download size={16} aria-hidden /> Download the app
                            </Link>
                        </div>
                    </form>
                    <div className='mt-7 flex max-w-xl flex-wrap items-center gap-2 text-xs'>
                        <span className='mr-auto font-semibold'>{windows ? 'PowerShell' : 'Install CLI'}</span>
                        {['macOS / Linux', 'Windows'].map((label, index) => (
                            <button key={label} type='button' aria-pressed={windows === Boolean(index)}
                                className='rounded-lg px-2 py-2 text-ui-muted hover:text-ui-text aria-pressed:bg-ui-raised aria-pressed:text-ui-text'
                                onClick={() => setWindows(Boolean(index))}>{label}</button>
                        ))}
                    </div>
                    <Command key={command} compact command={command} />
                </div>
                <HomepageTerminal />
            </div>
        </section>
    )
}
