import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import TaskGuides from '../src/app/help/taskGuides'
import HelpPage from '../src/app/help/page'
import TrustPage from '../src/app/trust/page'
import PrivacyPage from '../src/app/privacy/page'

test('public help shows all workflows without client state or a session', () => {
    const html = renderToStaticMarkup(<HelpPage />)
    expect(html.match(/<details open/g)).toHaveLength(3)
    for (const path of ['/ai', '/test', '/ti', '/organizations', '/trust', '/login', '/support']) {
        expect(html).toContain('href="' + path + '"')
    }
})

test('compact dashboard guides skip organization setup for an active workspace', () => {
    const active = renderToStaticMarkup(<TaskGuides dashboard hasOrganization />)
    expect(active).not.toContain('<details open')
    expect(active).not.toContain('href="/organizations"')
    expect(active).toContain('href="/help"')
    expect(renderToStaticMarkup(<TaskGuides dashboard />)).toContain('href="/organizations"')
})

test('trust references point to sections in the actual privacy policy', () => {
    const html = renderToStaticMarkup(<TrustPage />)
    const policy = renderToStaticMarkup(<PrivacyPage />)
    const anchors = [...html.matchAll(/href="\/privacy#([^"]+)"/g)]
    expect(anchors).toHaveLength(3)
    for (const [, anchor] of anchors) expect(policy).toContain('id="' + anchor + '"')
})
