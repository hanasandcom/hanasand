'use client'

import { ArrowLeft, Home, RefreshCcw, Search } from 'lucide-react'
import Link from 'next/link'
import './globals.css'

export default function GlobalError({ reset }: { error: Error & { digest?: string }, reset: () => void }) {
    return (
        <html lang='en' className='dark'>
            <head>
                <script dangerouslySetInnerHTML={{ __html: `
                    const root = document.documentElement
                    const mode = document.cookie.match(/(?:^|; *)theme=(light|graphite)(?:;|$)/)
                    root.dataset.theme = mode ? mode[1] : 'obsidian'
                    root.className = root.dataset.theme === 'light' ? 'light' : 'dark'
                ` }} />
            </head>
            <body className='min-h-screen bg-ui-canvas text-ui-primary dark:text-ui-text'>
                <main className='min-h-screen px-4 py-5 sm:px-8 sm:py-7'>
                    <div className='mx-auto flex min-h-[calc(100vh-2.5rem)] max-w-5xl flex-col sm:min-h-[calc(100vh-3.5rem)]'>
                        <section className='my-8 grid gap-6 py-4 md:py-8'>
                            <div className='max-w-2xl'>
                                <h1 className='mt-3 text-4xl font-semibold tracking-tight md:text-6xl'>Something went wrong.</h1>
                                <p className='mt-4 text-base leading-7 text-ui-primary dark:text-ui-muted md:text-lg'>
                                    This page hit an unexpected problem. Try again, or use one of the links below to continue working on Hanasand.
                                </p>
                                <div className='mt-7 flex flex-wrap gap-3'>
                                    <button type='button' onClick={reset} className='inline-flex h-11 items-center gap-2 rounded-lg bg-ui-primary px-4 text-sm font-semibold text-ui-on-primary transition hover:opacity-90'>
                                        <RefreshCcw className='h-4 w-4' />
                                        Try again
                                    </button>
                                    <Link href='/dashboard' className='inline-flex h-11 items-center gap-2 rounded-lg border border-ui-border bg-ui-panel px-4 text-sm font-semibold text-ui-text transition hover:border-ui-primary'>
                                        <Home className='h-4 w-4' />
                                        Dashboard
                                    </Link>
                                </div>
                            </div>
                        </section>
                        <nav aria-label='Recovery navigation' className='flex flex-wrap gap-x-5 gap-y-3 border-t border-ui-border pt-5 text-sm font-semibold'>
                            <Link href='/' className='inline-flex items-center gap-1 text-ui-primary dark:text-ui-muted hover:text-ui-primary'><ArrowLeft className='h-4 w-4' />Home</Link>
                            <Link href='/ti' className='inline-flex items-center gap-1 text-ui-primary dark:text-ui-muted hover:text-ui-primary'><Search className='h-4 w-4' />Threat search</Link>
                            <Link href='/findings' className='text-ui-primary dark:text-ui-muted hover:text-ui-primary'>Dark web monitoring</Link>
                            <Link href='/support' className='text-ui-primary dark:text-ui-muted hover:text-ui-primary'>Support</Link>
                        </nav>
                    </div>
                </main>
            </body>
        </html>
    )
}
