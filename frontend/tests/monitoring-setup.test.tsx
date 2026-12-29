import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import MonitoringSetup from '../src/app/dashboard/automation/MonitoringSetup'

test('dark web setup offers watchlists and delivery before a separate website check', () => {
    const html = renderToStaticMarkup(<MonitoringSetup />)
    for (const href of ['/organizations', '/watchlists', '/findings/actions', '/findings', '/findings/delivery', '/automation/health?setup=web']) {
        expect(html).toContain('href="' + href + '"')
    }
    expect(html).not.toContain('<form')
})
