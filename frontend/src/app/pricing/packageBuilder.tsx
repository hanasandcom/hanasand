'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { ArrowRight, Bot, Boxes, Check, CodeXml, Gauge, Globe, Radar, ScrollText, ShieldCheck, Users, Wrench } from 'lucide-react'
import { submitContactRequest } from '@/utils/contact/submitContactRequest'
import { estimate, includedSeat, maximum, starter, type Package } from './estimate'

const products = [
    ['seats', Users, 'Workspace seats', 'first seat free'],
    ['ai', Bot, 'Hanasand AI', 'million tokens / month'],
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
    ['Developers', CodeXml, { ...starter, seats: 10, ai: 100, compute: 3, logs: 0, browser: 25, checks: 15 }],
    ['Operations', ScrollText, { seats: 5, ai: 25, compute: 10, logs: 500, browser: 100, checks: 50, intel: 100, monitoring: 25, scanner: 10 }],
] as const

const field = 'min-h-11 min-w-0 rounded-lg border border-ui-border bg-ui-panel px-3 text-base text-ui-text focus:border-ui-danger'
const primary = 'flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-ui-primary px-4 text-sm font-semibold text-ui-on-primary disabled:opacity-60'

export default function PackageBuilder({ testMode }: { testMode: boolean }) {
    const [checkout, setCheckout] = useState(false)
    const [notice, setNotice] = useState('')
    const [index, setIndex] = useState(0)
    const [limits, setLimits] = useState<Package>(presets[0][2])
    const [review, setReview] = useState(false)
    const [sending, setSending] = useState(false)
    const [error, setError] = useState('')
    const [ticket, setTicket] = useState('')
    const name = presets[index][0]
    const quote = estimate(limits)
    const summary = products.map(([key, , label, unit]) => label + ': ' + limits[key] + ' ' + unit).join('\n')

    useEffect(() => {
        if (!new URLSearchParams(location.search).has('resume')) return
        try {
            const saved = JSON.parse(sessionStorage.getItem('package-v2') || 'null')
            if (saved && Number.isInteger(saved.index) && presets[saved.index] && estimate(saved.limits)) {
                setIndex(saved.index)
                setLimits(saved.limits)
            }
        } catch { /* The default package remains available without storage. */ }
    }, [])

    async function buy() {
        if (!quote || checkout) return
        setCheckout(true)
        setNotice('')
        try {
            try { sessionStorage.setItem('package-v2', JSON.stringify({ index, limits })) } catch { /* Storage is optional. */ }
            const response = await fetch('/api/billing/package', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, limits, total: quote.total }),
            })
            if (response.status === 401) {
                window.location.assign('/login?path=' + encodeURIComponent('/pricing?resume=1'))
                return
            }
            if (response.status === 409) {
                window.location.assign('/subscription')
                return
            }
            const result = await response.json()
            if (!response.ok || new URL(result.url).origin !== 'https://checkout.stripe.com') throw new Error()
            window.location.assign(result.url)
        } catch {
            setCheckout(false)
            setNotice('Checkout could not start. Refresh to check the latest price or request a quote.')
        }
    }

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (!quote) return
        if (!review) return buy()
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

    const receipt = ticket && (
        <div role='status' className='flex items-center gap-3 border-y border-ui-border py-6'>
            <Check size={20} /> Quote requested · {ticket}
            <button className='ml-auto underline' onClick={() => { setTicket(''); setReview(false) }}>New request</button>
        </div>
    )
    return (
        <form onSubmit={submit} className='grid gap-6'>
            <fieldset disabled={sending || checkout} className='grid min-w-0 gap-4'>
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
                    <div><p>{includedSeat}</p><p className='mt-1 text-ui-muted'>5 million tokens per seat · 19 kr per extra 5 million · 89 kr per extra seat</p></div>
                </div>
                <div className='grid gap-x-10 md:grid-cols-2'>
                    {products.map(([key, Icon, title, unit]) => (
                        <label key={key} className='flex min-h-16 items-center gap-3 border-b border-ui-border/60'>
                            <Icon size={18} aria-hidden className='shrink-0 text-ui-danger' />
                            <span className='grow text-sm font-medium'>{title}<span className='block text-xs font-normal text-ui-muted'>{unit}</span></span>
                            <input type='text' inputMode='numeric' required min={key === 'seats' ? 1 : key === 'ai' ? (limits.seats || 1) * starter.ai : 0} max={maximum[key]} step={1}
                                value={Number.isNaN(limits[key]) ? '' : limits[key]} onChange={event => {
                                    if (!/^\d*$/.test(event.currentTarget.value)) {
                                        event.currentTarget.value = String(limits[key] || '')
                                        return
                                    }
                                    const raw = event.currentTarget.value
                                    event.currentTarget.value = raw ? String(Math.min(maximum[key], Number(raw))) : ''
                                    const next = raw === '' ? NaN : Math.min(maximum[key], Math.max(0, Math.floor(Number(raw))))
                                    const changed = { ...limits, [key]: next }
                                    if (key === 'seats' && next > 0 && Number.isFinite(next)) {
                                        changed.ai = Math.min(maximum.ai, next * starter.ai + Math.max(0, (limits.ai || 0) - (limits.seats || 1) * starter.ai))
                                    }
                                    setLimits(changed)
                                }}
                                onBlur={() => {
                                    const min = key === 'seats' ? 1 : key === 'ai' ? (limits.seats || 1) * starter.ai : 0
                                    if (!(limits[key] >= min)) setLimits({ ...limits, [key]: min })
                                }}
                                className={field + ' w-24 text-right tabular-nums'} />
                        </label>
                    ))}
                </div>
            </fieldset>
            <div className='grid gap-2'>
                <details className='text-sm text-ui-muted'>
                    <summary className='cursor-pointer py-2'>Rates and included usage</summary>
                    {quote && <p className='py-2'>AI access after the allowance · {quote.freeAiSeats} seat · 0 kr</p>}
                    <p className='py-2'>Base package · 49 kr/month. Extra usage is priced in whole blocks.</p>
                    {quote?.items.map(({ key, price, units, rate, included }, i) => (
                        <div key={key} className='flex justify-between gap-3 border-t border-ui-border/50 py-2'>
                            <span>{products[i][2]} · {included} included · {rate} kr per {units}{key === 'ai' ? 'M tokens' : ' extra'}</span>
                            <span className='shrink-0'>{price} kr</span>
                        </div>
                    ))}
                </details>
            </div>
            <div className='sticky top-16 bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 border-y border-ui-border bg-ui-panel px-4 py-4'>
                <div>
                    <p className='text-xs text-ui-muted'>Monthly total · NOK</p>
                    <output className='text-2xl font-medium tracking-tight tabular-nums'>{quote ? quote.total + ' kr' : 'Check quantities'}</output>
                </div>
                <button type='button' onClick={buy} disabled={sending || checkout || !quote}
                    className='inline-flex min-h-11 items-center gap-2 rounded-lg bg-ui-primary px-4 text-sm font-semibold text-ui-on-primary disabled:opacity-60'>
                    {checkout ? 'Opening…' : testMode ? 'Test checkout' : 'Subscribe'} <ArrowRight size={16} />
                </button>
                {testMode && <p className='w-full text-xs text-ui-muted'>Stripe test mode · No real payments</p>}
                {notice && <p role='alert' className='w-full text-sm text-ui-danger'>{notice}</p>}
            </div>
            {receipt || (review ? (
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
            ) : <button type='button' onClick={() => {
                setReview(true)
                requestAnimationFrame(() => document.getElementById('quote-name')?.focus())
            }} className='w-fit text-sm text-ui-muted hover:underline'>Request a quote instead</button>)}
        </form>
    )
}
