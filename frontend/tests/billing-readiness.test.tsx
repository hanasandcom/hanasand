import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { billingMode } from '../src/app/pricing/billingMode'
import { billingPeriod, limitPreview } from '../src/app/dashboard/subscription/spending'
import PackageBuilder from '../src/app/pricing/packageBuilder'
import PricingPage from '../src/app/pricing/page'
import { BillingControls } from '../src/app/dashboard/subscription/billingControls'

test('unconfigured billing keeps quote requests and disables purchases', () => {
    expect(billingMode(undefined, 'configured')).toBe('unavailable')
    expect(billingMode('sk_live_example', '')).toBe('unavailable')
    expect(billingMode('sk_test_example', 'configured')).toBe('test')
    expect(billingMode('sk_live_example', 'configured')).toBe('live')
    const html = renderToStaticMarkup(<PackageBuilder testMode={false} unavailable />)
    expect(html).toContain('Checkout is unavailable')
    expect(html).toContain('Request a quote')
    expect(html).toMatch(/<button[^>]*aria-label="Checkout · Starter"[^>]*disabled/)
    expect(html).not.toContain('Stripe test mode')
})

test('public tools and spending controls are discoverable before checkout', () => {
    const html = renderToStaticMarkup(<PricingPage />)
    for (const route of ['/pwned', '/demo', '/intelligence', '/subscription#spending-limit']) {
        expect(html).toContain('href="' + route + '"')
    }
    const controls = renderToStaticMarkup(<BillingControls data={{ quotas: [], history: [] }} refresh={() => {}} />)
    expect(controls).toContain('id="spending-limit"')
})

test('limit estimates reflect commitments without claiming savings on current subscriptions', () => {
    const spend = { recurring: 100, pending: 15, unknown: false }
    expect(limitPreview('130', spend)).toStartWith('15 kr')
    expect(limitPreview('110', spend)).toContain('exceed this limit by 5 kr')
    expect(limitPreview('0', spend)).toContain('Existing subscriptions continue')
    expect(limitPreview('120', { ...spend, unknown: true })).toContain('cannot be calculated')
    for (const value of ['', '-1', '2.3', '1000000']) expect(limitPreview(value, spend)).toBe('')
})

test('billing periods use UTC and avoid predicting renewal dates', () => {
    expect(billingPeriod('2026-12-30T23:00:00Z', true)).toBe('Cancels on 30 Dec 2026 (UTC)')
    expect(billingPeriod('2026-12-30T23:00:00Z')).toStartWith('Period ends')
    expect(billingPeriod('invalid')).toBe('')
    expect(billingPeriod(null, true)).toBe('Cancels at period end')
})
