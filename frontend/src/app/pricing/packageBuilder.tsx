'use client'
import { deltaLabel, loadUpgrade, type Upgrade } from './upgrade'
import ChangePlan from './changePlan'
import Link from 'next/link'
import { useEffect, useState, type FormEvent } from 'react'
import { SlidersHorizontal, Check } from 'lucide-react'
import { products, presets } from './packageProducts'
import PackageAllowances from './PackageAllowances'
import { PaymentButton, CheckoutNotice } from './checkoutButton'
import { submitContactRequest } from '@/utils/contact/submitContactRequest'
import { estimate, includedSeat, starter, type Package } from './estimate'
const field = 'min-h-11 min-w-0 rounded-lg border border-ui-border bg-ui-panel px-3 text-base text-ui-text focus:border-ui-danger'
const primary = 'flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-ui-primary px-4 text-sm font-semibold text-ui-on-primary disabled:opacity-60'
export default function PackageBuilder({ testMode, unavailable = false }: { testMode: boolean, unavailable?: boolean }) {
    const [checkout, setCheckout] = useState(false)
    const [changing, change] = useState(false)
    const [notice, setNotice] = useState('')
    const [large, setLarge] = useState(false)
    const [index, setIndex] = useState(0)
    const [limits, setLimits] = useState<Package>(presets[0][2])
    const [review, setReview] = useState(false)
    const [sending, setSending] = useState(false)
    const [error, setError] = useState('')
    const [ticket, setTicket] = useState('')
    const [upgrade, setUpgrade] = useState<Upgrade>()
    const [loading, setLoading] = useState(false)
    const [expired, setExpired] = useState(false)
    const quote = estimate(limits)
    const name = quote?.name ?? presets[index][0]
    const summary = products.map(([key, , label, unit]) => label + ': ' + limits[key] + ' ' + unit).join('\n')
    useEffect(() => {
        const query = new URLSearchParams(location.search)
        if (query.has('upgrade')) {
            const controller = new AbortController()
            setLoading(true)
            loadUpgrade(query.get('upgrade') || '', controller.signal).catch(() => null).then(result => {
                if (controller.signal.aborted) return
                setLoading(false)
                if (!result) return setExpired(true)
                const i = presets.findIndex(([title]) => title === result.name)
                setIndex(i)
                setLarge(i >= 3)
                setLimits(result.limits)
                setUpgrade(result)
            })
            return () => controller.abort()
        }
        if (!query.has('resume')) return
        try {
            const saved = JSON.parse(sessionStorage.getItem('package-v4') || 'null')
            if (saved && Number.isInteger(saved.index) && presets[saved.index] && estimate(saved.limits)) {
                setLarge(saved.index >= 3)
                setIndex(saved.index)
                setLimits({ ...saved.limits, compute: Math.max(starter.compute, saved.limits.compute) })
            }
        } catch { /* The default package remains available without storage. */ }
    }, [])
    async function buy() {
        if (!quote || checkout || unavailable || loading || expired) return
        if (upgrade?.monthly) return change(true)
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
                setCheckout(false)
                change(true)
                return
            }
            const result = await response.json()
            if (response.status === 422) {
                setCheckout(false)
                setNotice('Review your monthly limit and pending payments in Usage & billing.')
                return
            }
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
    if (loading) return <p role='status'>Checking your current allowances…</p>
    if (expired) return <p role='status'>This upgrade is unavailable.{' '}
        <Link className='underline' href='/subscription'>Refresh usage</Link> or{' '}
        <button type='button' className='underline' onClick={() => {
            history.replaceState(history.state, '', '/pricing')
            setExpired(false)
        }}>view all plans</button>.</p>
    const receipt = ticket && (
        <div role='status' className='flex items-center gap-3 border-y border-ui-border py-6'>
            <Check size={20} /> Quote requested · {ticket}
            <button className='ml-auto underline' onClick={() => { setTicket(''); setReview(false) }}>New request</button>
        </div>
    )
    return (
        <form onSubmit={submit} className='grid gap-6'>
            {changing && <ChangePlan name={name} limits={limits} close={() => change(false)} />}
            <fieldset aria-label='Monthly package' disabled={sending || checkout} className='grid min-w-0 gap-4'>
                <div className='flex min-h-13 items-center gap-2 rounded-xl border border-ui-border bg-ui-panel p-1.5 pl-4 text-sm'>
                    <span className='min-w-0 grow truncate font-medium'>{name}</span>
                    <span className='sr-only' id='monthly-total'>Monthly total</span><output aria-labelledby='monthly-total' className='tabular-nums'>{quote ? quote.total + ' kr' : 'Check quantities'}</output>
                    <span className='text-xs text-ui-muted'>/ mo</span>
                    <button type='button' aria-label='Customize plan' title='Customize plan' className='p-2 text-ui-muted hover:text-ui-text' onClick={()=>{
                        document.getElementById('custom-plan')?.toggleAttribute('open')
                    }}><SlidersHorizontal size={16}/></button>
                    <PaymentButton label={(testMode ? 'Test checkout' : 'Checkout') + ' · ' + name}
                        busy={checkout} disabled={sending || !quote || unavailable} onClick={buy} />
                </div>
                <CheckoutNotice message={notice} />
                {upgrade && quote && <section className='grid gap-1 text-sm' aria-live='polite'>
                    <div className='flex flex-wrap justify-between gap-2'>
                        <strong>{upgrade.before} → {limits[upgrade.key]} {upgrade.unit}</strong>
                        <span>{deltaLabel(quote.total - upgrade.monthly)}</span>
                    </div>
                    <p className='text-xs text-ui-muted'>Package · {upgrade.monthly} → {quote.total} kr/month.
                        {' '}Review any amount due before confirming.</p>
                    <Link href='/subscription' className='w-fit text-xs underline'>Back to usage</Link>
                </section>}
                <div className='flex flex-wrap items-center justify-between gap-2'>
                    <div className={'flex flex-wrap rounded-lg bg-ui-panel p-1 ' + (large ? 'w-full' : 'max-w-full')}>
                        {presets.map(([title, Icon, preset], i) => (i >= 3) === large && (
                            <button key={title} type='button' aria-pressed={!upgrade && i === index}
                                onClick={() => { setUpgrade(undefined); setIndex(i); setLimits(preset) }}
                                className='flex flex-auto items-center justify-center gap-1.5 rounded-md px-2 py-2 text-xs text-ui-muted aria-pressed:bg-ui-raised aria-pressed:text-ui-text sm:px-3 sm:text-sm'>
                                <Icon size={15} aria-hidden className='hidden sm:block' />
                                <span>{title}</span>
                                <span className='hidden text-xs tabular-nums text-ui-muted sm:inline'>{estimate(preset)?.total} kr</span>
                            </button>
                        ))}
                    </div>
                    <button type='button' className='py-2 text-xs text-ui-muted hover:underline' onClick={() => {
                        const next = large ? 0 : 3
                        setUpgrade(undefined)
                        setLarge(!large)
                        setIndex(next)
                        setLimits(presets[next][2])
                    }}>{large ? 'Smaller plans' : 'Larger teams'} ↗</button>
                </div>
                {unavailable && <p role='status' className='text-sm text-ui-muted'>Checkout is unavailable. Request a quote.</p>}
                {testMode && <p className='text-xs text-ui-muted'>Stripe test mode · No real payments</p>}
                <PackageAllowances limits={limits} index={index} name={name} setLimits={setLimits}
                    floor={upgrade?.floor} quote={quote}/>
            </fieldset>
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
