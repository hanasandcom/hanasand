import { expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import Usage, { type UsageData } from '../src/app/dashboard/subscription/usage'

test('billing outage copy does not ask an already signed-in customer to sign in again', () => {
    const html = renderToStaticMarkup(createElement(Usage, { data: null, refresh() {}, children: null }))
    expect(html).toContain('Usage data is unavailable. Refresh to try again.')
    expect(html).not.toContain('Sign in or refresh')
})

test('an account without usage meters gets an explicit empty state', () => {
    const data = { quotas: [], history: [], runs: [], messages: [] } as UsageData
    const html = renderToStaticMarkup(createElement(Usage, { data, refresh() {}, children: null }))
    expect(html).toContain('No metered usage to report yet.')
})
