'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Bot, Printer, RotateCcw, Server, ShieldCheck } from 'lucide-react'
import styles from './demo.module.css'

const findings = [
    {
        subject: 'Supplier access alert',
        asset: 'freight.example',
        source: 'A supplier reported that a former contractor still had an active account.',
        vm: 'orders-01',
        service: 'orders-api',
        logs: ['08:12  Supplier sign-in denied', '08:14  Account disabled', '08:17  Session count verified at zero'],
        summary: 'The supplier account is disabled. No sessions remained at 08:17. Check earlier access with the supplier before closing.',
        action: 'Supplier confirmed no earlier access',
    },
    {
        subject: 'Unexpected certificate',
        asset: 'portal.fjord.example',
        source: 'The certificate watchlist flagged an unfamiliar issuer on the customer portal.',
        vm: 'edge-02',
        service: 'gateway',
        logs: ['09:30  Change 104 approved', '09:32  Certificate renewed', '09:35  Health check passed'],
        summary: 'The renewal followed an approved change. Compare its certificate fingerprint with the change record.',
        action: 'Fingerprint matched change 104',
    },
] as const

const steps = ['Finding', 'Infrastructure', 'AI review', 'Report']

export default function Demo() {
    const [index, select] = useState(0)
    const [step, go] = useState(0)
    const [closed, setClosed] = useState<number[]>([])
    const item = findings[index]
    const resolved = closed.includes(index)
    const open = findings.length - closed.length

    return (
        <main className='bg-ui-canvas text-ui-text'>
            <div className='mx-auto max-w-5xl px-5 py-10 sm:py-16'>
                <div className='flex flex-wrap items-center justify-between gap-3'>
                    <p className='text-xs font-semibold uppercase tracking-widest'>Interactive demo · Fictional data</p>
                    <button className={styles.link} onClick={() => { select(0); go(0); setClosed([]) }}>
                        <RotateCcw size={15} /> Reset demo
                    </button>
                </div>
                <h1 className='mt-5 text-4xl font-medium tracking-tight'>Fjord Freight</h1>
                <p className='mt-3'>Follow a finding from the watchlist to the incident report. Changes stay in this tab.</p>
                <div className='my-8 grid grid-cols-3 gap-3 border-y border-ui-border py-5'>
                    {[[open, 'Open'], [closed.length, 'Resolved'], [findings.length, 'Watched domains']].map(([value, label]) => (
                        <div key={label}><strong className='block text-3xl font-medium'>{value}</strong>{label}</div>
                    ))}
                </div>
                <div className='grid gap-6 md:grid-cols-[15rem_minmax(0,1fr)]'>
                    <aside>
                        <h2 className='mb-3 font-medium'>Watchlist</h2>
                        {findings.map((row, i) => (
                            <button key={row.asset} className={styles.row} aria-pressed={index === i}
                                onClick={() => { select(i); go(0) }}>
                                <span className='block text-xs uppercase tracking-wider'>{closed.includes(i) ? 'Resolved' : 'Open'}</span>
                                <strong className='my-1 block font-medium'>{row.subject}</strong>
                                {row.asset}
                            </button>
                        ))}
                    </aside>
                    <section className='min-w-0 rounded-2xl border border-ui-border p-5 sm:p-7'>
                        <div className='flex flex-wrap gap-x-5 gap-y-2 border-b border-ui-border pb-4'>
                            {steps.map((title, i) => (
                                <button key={title} className={styles.step} aria-current={step === i ? 'step' : undefined}
                                    onClick={() => go(i)}>{i + 1}. {title}</button>
                            ))}
                        </div>
                        <article className='my-6 space-y-4 leading-7' aria-live='polite'>
                            <h2 className='text-xl font-medium'>{item.subject}</h2>
                            {(step === 0 || step === 3) && <p>{item.source}</p>}
                            {(step === 1 || step === 3) && <>
                                <p className='flex items-center gap-2'><Server size={18} /> {item.vm} · {item.service} · Running</p>
                                <div className='rounded-lg bg-slate-950 p-4 font-mono text-sm leading-7 text-slate-100'>
                                    {item.logs.map(log => <p key={log}>{log}</p>)}
                                </div>
                            </>}
                            {(step === 2 || step === 3) && <>
                                <h3 className='flex items-center gap-2 font-medium'><Bot size={19} /> Sample AI assessment</h3>
                                <p>{item.summary}</p>
                                {resolved ? <p>Resolved · {item.action}.</p> : step === 2 &&
                                    <button className={styles.link} onClick={() => { setClosed([...closed, index]); go(3) }}>
                                        <ShieldCheck size={18} /> Simulate verification and resolve
                                    </button>}
                            </>}
                            {step === 3 && <p>Organization total · {open} open · {closed.length} resolved</p>}
                        </article>
                        {step < 3 ? <button className={styles.primary} onClick={() => go(step + 1)}>
                            {['Inspect infrastructure', 'Review AI assessment', 'View report'][step]} <ArrowRight size={17} />
                        </button> : <div className='flex flex-wrap gap-5'>
                            <button className={styles.primary} onClick={() => window.print()}><Printer size={17} /> Print or save PDF</button>
                            <Link className={styles.link} href='/automation?setup=dwm'>Set up monitoring <ArrowRight size={16} /></Link>
                        </div>}
                    </section>
                </div>
            </div>
            <section className={styles.report}>
                <p>Hanasand · Fictional demo data</p>
                <h1>Fjord Freight · Incident report</h1>
                <p>{open} open · {closed.length} resolved</p>
                {findings.map((row, i) => (
                    <article key={row.asset}>
                        <h2>{row.subject} · {row.asset}</h2>
                        <p>{row.source}</p>
                        <p>{row.vm} · {row.service}</p>
                        {row.logs.map(log => <p key={log}>{log}</p>)}
                        <p>Sample AI assessment · {row.summary}</p>
                        <strong>{closed.includes(i) ? 'Resolved · ' + row.action : 'Open · Verification pending'}</strong>
                    </article>
                ))}
            </section>
        </main>
    )
}
