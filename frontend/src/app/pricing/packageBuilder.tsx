'use client'

import { useState, type FormEvent } from 'react'
import { ArrowRight, Bot, Boxes, Check, CodeXml, Gauge, Globe, Radar, ScrollText, ShieldCheck, Users, Wrench } from 'lucide-react'
import { submitContactRequest } from '@/utils/contact/submitContactRequest'
import { estimate, includedSeat, starter, type Package } from './estimate'

const products = [
    ['seats', Users, 'Workspace seats', 'first seat free'],
    ['ai', Bot, 'Hanasand AI', 'messages / month'],
    ['compute', Boxes, 'VMs & containers', '1 GiB instances'],
    ['logs', ScrollText, 'Logs', 'GB / month'],
    ['browser', Globe, 'Sandbox', 'runs / month'],
    ['checks', Gauge, 'Load testing', 'checks / month'],
    ['intel', Radar, 'Threat intelligence', 'searches / day'],
    ['monitoring', ShieldCheck, 'Monitoring', 'watch terms'],
    ['scanner', Wrench, 'Security Scanner', 'targets'],
] as const

const presets = [
    ['Starter', Boxes, starter],
    ['Developers', CodeXml, { ...starter, seats: 10, ai: 5000, compute: 3, logs: 0, browser: 25, checks: 15 }],
    ['Operations', ScrollText, { seats: 5, ai: 1250, compute: 10, logs: 500, browser: 100, checks: 50, intel: 100, monitoring: 25, scanner: 10 }],
] as const

const field = 'min-h-11 min-w-0 rounded-lg border border-ui-border bg-ui-panel px-3 text-base text-ui-text focus:border-ui-danger'
const primary = 'flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-ui-primary px-4 text-sm font-semibold text-ui-on-primary disabled:opacity-60'

export default function PackageBuilder() {
    const [index, setIndex] = useState(0)
    const [limits, setLimits] = useState<Package>(presets[0][2])
    const [review, setReview] = useState(false)
    const [sending, setSending] = useState(false)
    const [error, setError] = useState('')
    const [ticket, setTicket] = useState('')
    const name = presets[index][0]
    const quote = estimate(limits)
    const summary = products.map(([key, , label, unit]) => label + ': ' + limits[key] + ' ' + unit).join('\n')

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (!quote) return
        if (!review) {
            setReview(true)
            requestAnimationFrame(() => document.getElementById('quote-name')?.focus())
            return
        }
        const data = new FormData(event.currentTarget)
        setSending(true)
        setError('')
        try {
            const result = await submitContactRequest({
                name: String(data.get('name')).trim(), email: String(data.get('email')).trim(),
                subject: 'Monthly subscription quote · ' + name,
                message: 'Estimate: ' + quote.total + ' NOK / month\n' + includedSeat + '\nAdditional seats: ' + quote.additionalSeats + '\n' + summary + '\n' + String(data.get('notes') || '').trim(),
                source: '/pricing', website: String(data.get('website') || ''),
            })
            if (!result.ticketId) throw new Error()
            setTicket(result.ticketId)
        } catch {
            setError('Request failed. Check your details and try again.')
        } finally { setSending(false) }
    }

    if (ticket) return (
        <div role='status' className='flex items-center gap-3 border-y border-ui-border py-6'>
            <Check size={20} /> Quote requested · {ticket}
            <button className='ml-auto underline' onClick={() => { setTicket(''); setReview(false) }}>New request</button>
        </div>
    )
    return (
        <form onSubmit={submit} className='grid gap-6'>
            <fieldset disabled={sending} className='grid min-w-0 gap-4'>
                <legend className='mb-3 text-sm text-ui-muted'>Monthly package</legend>
                <div className='grid grid-cols-3 gap-1 rounded-xl border border-ui-border bg-ui-panel p-1'>
                    {presets.map(([title, Icon, preset], i) => (
                        <button key={title} type='button' aria-pressed={i === index} onClick={() => { setIndex(i); setLimits(preset) }}
                            className='flex min-h-12 flex-col items-center justify-center gap-1 rounded-lg py-2 text-xs font-medium text-ui-muted hover:text-ui-text aria-pressed:bg-ui-raised aria-pressed:text-ui-text sm:flex-row sm:gap-2 sm:text-sm'>
                            <Icon size={17} aria-hidden className={i === index ? 'text-ui-danger' : ''} />{title}
                        </button>
                    ))}
                </div>
                <div className='flex items-start gap-3 text-sm'>
                    <Bot className='shrink-0 text-ui-danger' size={18} aria-hidden />
                    <div><p>{includedSeat}</p><p className='mt-1 text-ui-muted'>250 AI messages per seat included. Extra seats cost 89 kr/month.</p></div>
                </div>
                <div className='grid gap-x-10 md:grid-cols-2'>
                    {products.map(([key, Icon, title, unit]) => (
                        <label key={key} className='flex min-h-16 items-center gap-3 border-b border-ui-border/60'>
                            <Icon size={18} aria-hidden className='shrink-0 text-ui-danger' />
                            <span className='grow text-sm font-medium'>{title}<span className='block text-xs font-normal text-ui-muted'>{unit}</span></span>
                            <input type='number' required min={key === 'seats' ? 1 : key === 'ai' ? (limits.seats || 1) * starter.ai : 0} max={99999999} step={1}
                                value={Number.isNaN(limits[key]) ? '' : limits[key]} onChange={event => {
                                    const next = event.currentTarget.valueAsNumber
                                    const changed = { ...limits, [key]: next }
                                    if (key === 'seats' && next > 0 && Number.isFinite(next)) {
                                        changed.ai = next * starter.ai + Math.max(0, limits.ai - (limits.seats || 1) * starter.ai)
                                    }
                                    setLimits(changed)
                                }}
                                className={field + ' w-24 text-right tabular-nums'} />
                        </label>
                    ))}
                </div>
            </fieldset>
            <div className='grid gap-2'>
                <div className='flex flex-wrap items-baseline justify-between gap-2'>
                    <span className='text-sm text-ui-muted'>Monthly estimate</span>
                    <output className='text-3xl font-medium tracking-tight tabular-nums'>{quote ? quote.total + ' kr' : '—'}</output>
                </div>
                <details className='text-sm text-ui-muted'>
                    <summary className='cursor-pointer py-2'>Rates and included usage</summary>
                    {quote && <p className='py-2'>AI access after the allowance · {quote.freeAiSeats} seat · 0 kr</p>}
                    <p className='py-2'>Base package · 49 kr/month. Extra usage is priced in whole blocks.</p>
                    {quote?.items.map(({ key, price, units, rate, included }, i) => (
                        <div key={key} className='flex justify-between gap-3 border-t border-ui-border/50 py-2'>
                            <span>{products[i][2]} · {included} included · {rate} kr per {units} extra</span>
                            <span className='shrink-0'>{price} kr</span>
                        </div>
                    ))}
                </details>
            </div>
            {review ? (
                <div className='grid gap-3 rounded-xl border border-ui-border p-4'>
                    <h2 className='font-semibold'>Request a monthly quote</h2>
                    <div className='grid gap-3 sm:grid-cols-2'>
                        <input id='quote-name' className={field} name='name' placeholder='Name' aria-label='Name' required minLength={2} autoComplete='name' />
                        <input className={field} type='email' name='email' placeholder='Email' aria-label='Email' required autoComplete='email' />
                        <input name='website' hidden tabIndex={-1} autoComplete='off' />
                    </div>
                    <textarea className={field + ' py-2'} name='notes' aria-label='Additional requirements' maxLength={1200} placeholder='Optional requirements, such as log retention or VM sizes' />
                    {error && <p role='alert'>{error}</p>}
                    <button className={primary} disabled={sending}>{sending ? 'Sending…' : 'Send quote request'}</button>
                </div>
            ) : <button className={primary}>Request a quote <ArrowRight size={16} /></button>}
        </form>
    )
}
