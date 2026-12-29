'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { Bot, Building2, Boxes, Briefcase, Layers, Rocket, Check, CodeXml, Gauge, Globe, Radar, ScrollText, ShieldCheck, Users, Wrench } from 'lucide-react'
import Quantity from './quantity'
import { PaymentButton } from './checkoutButton'
import { submitContactRequest } from '@/utils/contact/submitContactRequest'
import { bundles, estimate, includedSeat, maximum, starter, type Package } from './estimate'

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

const icons = { Starter: Boxes, Developers: CodeXml, Team: Users, Studio: Layers, Operations: ScrollText, Business: Briefcase, Scale: Rocket, Enterprise: Building2 }
const presets = bundles.map(([name, , limits]) => [name, icons[name], limits] as const)

const field = 'min-h-11 min-w-0 rounded-lg border border-ui-border bg-ui-panel px-3 text-base text-ui-text focus:border-ui-danger'
const primary = 'flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-ui-primary px-4 text-sm font-semibold text-ui-on-primary disabled:opacity-60'

export default function PackageBuilder({ testMode }: { testMode: boolean }) {
    const [checkout, setCheckout] = useState(false)
    const [notice, setNotice] = useState('')
    const [large, setLarge] = useState(false)
    const [index, setIndex] = useState(0)
    const [limits, setLimits] = useState<Package>(presets[0][2])
    const [review, setReview] = useState(false)
    const [sending, setSending] = useState(false)
    const [error, setError] = useState('')
    const [ticket, setTicket] = useState('')
    const quote = estimate(limits)
    const name = quote?.name ?? presets[index][0]
    const summary = products.map(([key, , label, unit]) => label + ': ' + limits[key] + ' ' + unit).join('\n')

    useEffect(() => {
        if (!new URLSearchParams(location.search).has('resume')) return
        try {
            const saved = JSON.parse(sessionStorage.getItem('package-v4') || 'null')
            if (saved && Number.isInteger(saved.index) && presets[saved.index] && estimate(saved.limits)) {
                setLarge(saved.index >= 3)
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
            try { sessionStorage.setItem('package-v4', JSON.stringify({ index, limits })) } catch { /* Storage is optional. */ }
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
                <legend className='sr-only'>Monthly package</legend>
                <div className='flex items-center justify-between text-sm'>
                    <span className='text-ui-muted'>Monthly plan</span>
                    <button type='button' className='py-2 hover:underline' onClick={() => {
                        const next = large ? 0 : 3
                        setLarge(!large)
                        setIndex(next)
                        setLimits(presets[next][2])
                    }}>{large ? 'Smaller plans' : 'Larger teams'} ↗</button>
                </div>
                <div className={'grid gap-2 ' + (large ? 'grid-cols-2 sm:grid-cols-5' : 'grid-cols-3')}>
                    {presets.map(([title, Icon, preset], i) => (i >= 3) === large && (
                        <button key={title} type='button' aria-pressed={i === index} onClick={() => { setIndex(i); setLimits(preset) }}
                            className='grid justify-items-start gap-2 rounded-xl border border-ui-border p-2 text-xs text-ui-muted hover:bg-ui-panel aria-pressed:border-ui-danger aria-pressed:bg-ui-panel aria-pressed:text-ui-text sm:p-4 sm:text-sm'>
                            <Icon size={17} aria-hidden className={i === index ? 'text-ui-danger' : ''} />
                            <span>{title}</span>
                            <span className='text-base font-medium tabular-nums sm:text-xl'>{estimate(preset)?.total} kr</span>
                        </button>
                    ))}
                </div>
                <div className='flex flex-wrap gap-x-5 gap-y-2 py-2 text-sm'>
                    <span>{limits.seats} {limits.seats === 1 ? 'seat' : 'seats'}</span>
                    <span>{limits.ai}M AI tokens</span>
                    <span>{limits.logs} GB logs</span>
                </div>
                <details className='border-t border-ui-border'>
                    <summary className='cursor-pointer py-4 text-sm font-medium'>Customize plan</summary>
                    <p className='pb-2 text-sm text-ui-muted'>{includedSeat}</p>
                    <div className='grid gap-x-10 md:grid-cols-2'>
                        {products.map(([key, Icon, title, unit]) => (
                            <div key={key} className='flex min-h-16 items-center gap-3 border-b border-ui-border/60'>
                                <Icon size={18} aria-hidden className='shrink-0 text-ui-danger' />
                                <span className='grow text-sm font-medium'>{title}<span className='block text-xs font-normal text-ui-muted'>{unit}</span></span>
                                <Quantity key={index} label={title} value={limits[key]} max={maximum[key]}
                                    min={key === 'seats' ? 1 : key === 'ai' ? limits.seats * starter.ai : 0}
                                    step={key === 'ai' ? 5 : 1}
                                    change={next => {
                                        const changed = { ...limits, [key]: next }
                                        if (key === 'seats') {
                                            changed.ai = Math.min(maximum.ai, limits.ai + (next - limits.seats) * starter.ai)
                                        }
                                        setLimits(changed)
                                    }} />
                            </div>
                        ))}
                    </div>
                    <details className='text-sm text-ui-muted'>
                        <summary className='cursor-pointer py-2'>Rates and included usage</summary>
                        {quote && <p className='py-2'>AI access after the allowance · {quote.freeAiSeats} seat · 0 kr</p>}
                        <p className='py-2'>{quote?.name} · {quote?.base} kr/month. Extra usage is priced in whole blocks.</p>
                        {quote?.items.map(({ key, price, units, rate, included }, i) => (
                            <div key={key} className='flex justify-between gap-3 border-t border-ui-border/50 py-2'>
                                <span>{products[i][2]} · {included} included · {rate} kr per {units}{key === 'ai' ? 'M tokens' : ' extra'}</span>
                                <span className='shrink-0'>{price} kr</span>
                            </div>
                        ))}
                    </details>
                </details>
            </fieldset>
            <div className='sticky top-16 bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 border-y border-ui-border bg-ui-panel py-4 pl-4 pr-20 xl:pr-4'>
                <div>
                    <p className='text-xs text-ui-muted'>Monthly total · {name}</p>
                    <output className='text-2xl font-medium tracking-tight tabular-nums'>{quote ? quote.total + ' kr' : 'Check quantities'}</output>
                </div>
                <PaymentButton label={(testMode ? 'Test checkout' : 'Checkout') + ' · ' + name}
                    busy={checkout} disabled={sending || !quote} onClick={buy} />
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
