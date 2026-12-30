'use client'

import { useState } from 'react'
import { openHomeChat } from '@/components/header/homeChat'
import Link from 'next/link'
import { Rocket, Server, ShieldCheck, ArrowUp, Download, MessageCircle } from 'lucide-react'
import Command from './download/command'
import HomepageTerminal from './homepageTerminal'

export default function HomepageAI() {
    const [tab, setTab] = useState('Install')
    const [windows, setWindows] = useState(false)
    const command = windows ? 'irm https://hanasand.com/install.ps1 | iex' : 'curl -fsSL https://hanasand.com/install.sh | sh'
    return (
        <section aria-label='Hanasand AI'>
            <div className='mx-auto grid max-w-[784px] items-center gap-5 px-4 py-5 md:gap-8 md:px-10 md:py-10 xl:max-w-[1440px] xl:grid-cols-2 xl:gap-14 xl:px-16 xl:py-16'>
                <div className='min-w-0'>
                    <div className='flex items-center justify-between gap-2'>
                        <Link href='/tools' className='text-sm font-semibold text-ui-primary hover:underline'>Explore all tools →</Link>
                        <Link href='/download' aria-label='Download the app'
                            className='inline-flex min-h-10 items-center gap-1.5 rounded-full border border-ui-border px-3 text-xs font-semibold hover:bg-ui-raised'>
                            <Download size={15} aria-hidden /> Download
                        </Link>
                    </div>
                    <h1 id='home-ai-title' className='mt-5 text-balance text-4xl font-medium leading-tight tracking-[-0.045em] md:text-5xl'>
                        Build, run and secure your systems with AI.
                    </h1>
                    <p className='mt-4 leading-7 text-ui-muted'>Use Hanasand AI to review code, trace service errors and investigate threats.</p>
                    <nav aria-label='Explore by task' className='mt-4 flex flex-wrap gap-5 text-sm font-semibold'>
                        <Link className='inline-flex items-center gap-2 rounded-lg bg-ui-text px-4 py-3 text-ui-canvas' href='/applications?new=1'>
                            <Rocket size={17}/> Deploy an application</Link>
                        <Link className='inline-flex items-center gap-2 hover:underline' href='/vms'><Server size={16}/> Cloud servers</Link>
                        <Link className='inline-flex items-center gap-2 hover:underline' href='/intelligence'><ShieldCheck size={16}/> Security intelligence</Link>
                    </nav>
                    <div className='mt-4 flex rounded-xl border border-ui-border bg-ui-panel p-1 md:mt-6'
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
                        className={`mt-3 md:mt-5 ${tab === 'Chat' ? 'block' : 'hidden'}`} onSubmit={event => {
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
                        <div className='mt-4 flex flex-wrap gap-2 text-sm font-semibold md:hidden'>
                            <button className='home-search-button inline-flex min-h-12 items-center gap-2 rounded-full px-4'>
                                <MessageCircle size={16} aria-hidden /> Chat now
                            </button>
                        </div>
                    </form>
                    <div id='home-panel-Install' role='tabpanel' aria-label='Install'
                        className={`mt-3 md:mt-5 ${tab === 'Install' ? 'block' : 'hidden'}`}>
                        <div className='flex flex-wrap items-center gap-2 text-xs'>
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
