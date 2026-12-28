'use client'

import { useState } from 'react'
import { openHomeChat } from '@/components/header/homeChat'
import Link from 'next/link'
import { ArrowUp, Download, MessageCircle } from 'lucide-react'
import Command from './download/command'
import HomepageTerminal from './homepageTerminal'

export default function HomepageAI() {
    const [tab, setTab] = useState('Install')
    const [windows, setWindows] = useState(false)
    const command = windows ? 'irm https://hanasand.com/install.ps1 | iex' : 'curl -fsSL https://hanasand.com/install.sh | sh'
    return (
        <section aria-labelledby='home-ai-title' className='border-b border-ui-border'>
            <div className='home-wrap grid items-center gap-5 px-4 py-5 md:gap-8 md:px-10 md:py-10 lg:grid-cols-2 lg:gap-12 lg:px-16 lg:py-16'>
                <div className='min-w-0'>
                    <div className='flex items-center justify-between gap-2'>
                        <h1 id='home-ai-title' className='text-[clamp(28px,9vw,36px)] font-medium tracking-[-0.055em] md:text-6xl'>Hanasand AI</h1>
                        <Link href='/download' aria-label='Download the app'
                            className='inline-flex min-h-10 items-center gap-1.5 rounded-full border border-ui-border px-3 text-xs font-semibold md:hidden'>
                            <Download size={15} aria-hidden /> Download
                        </Link>
                    </div>
                    <p className='mt-4 hidden max-w-lg text-lg leading-7 text-ui-muted md:block'>
                        See where your VMs run, check host load, and send subagents to investigate in parallel.
                    </p>
                    <div className='mt-4 flex rounded-xl border border-ui-border bg-ui-panel p-1 md:hidden'
                        role='tablist' aria-label='Get started with Hanasand AI'>
                        {['Install', 'Chat'].map(label => (
                            <button key={label} id={`home-tab-${label}`} type='button' role='tab'
                                aria-controls={`home-panel-${label}`} aria-selected={tab === label} tabIndex={tab === label ? 0 : -1}
                                className='min-h-10 flex-1 rounded-lg text-sm font-semibold text-ui-muted aria-selected:bg-ui-raised aria-selected:text-ui-text'
                                onClick={() => setTab(label)}
                                onKeyDown={event => {
                                    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
                                    event.preventDefault()
                                    const next = event.key === 'Home' ? 'Install' : event.key === 'End' ? 'Chat' : label === 'Chat' ? 'Install' : 'Chat'
                                    setTab(next)
                                    document.getElementById(`home-tab-${next}`)?.focus()
                                }}>{label}</button>
                        ))}
                    </div>
                    <form id='home-panel-Chat' role='tabpanel' aria-label='Chat'
                        className={`mt-3 max-w-xl md:mt-6 md:block ${tab === 'Chat' ? 'block' : 'hidden'}`} onSubmit={event => {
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
                            <Link href='/download' className='home-monitor-link hidden min-h-12 md:inline-flex items-center gap-2 rounded-full border px-4'>
                                <Download size={16} aria-hidden /> Download the app
                            </Link>
                        </div>
                    </form>
                    <div id='home-panel-Install' role='tabpanel' aria-label='Install'
                        className={`mt-3 md:mt-7 md:block ${tab === 'Install' ? 'block' : 'hidden'}`}>
                        <div className='flex max-w-xl flex-wrap items-center gap-2 text-xs'>
                            <span className='mr-auto font-semibold'>{windows ? 'PowerShell' : 'Install CLI'}</span>
                            {['macOS / Linux', 'Windows'].map((label, index) => (
                                <button key={label} type='button' aria-pressed={windows === Boolean(index)}
                                    className='rounded-lg px-2 py-2 text-ui-muted hover:text-ui-text aria-pressed:bg-ui-raised aria-pressed:text-ui-text'
                                    onClick={() => setWindows(Boolean(index))}>{label}</button>
                            ))}
                        </div>
                        <Command key={command} compact command={command} />
                    </div>
                </div>
                <HomepageTerminal />
            </div>
        </section>
    )
}
