import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { InvestigationLinks } from '../src/components/ti/InvestigationLinks'
import { investigationDomain, investigationTerm, reportDomain } from '../src/components/ti/investigation'
import { sandboxDraft } from '../src/app/sandbox/_browser/browser/useSandboxTarget'
import { ensureTerm } from '../src/app/dashboard/findings/workflow-terms'

test('a report passes only the hostname to other tools', () => {
    const html = renderToStaticMarkup(<InvestigationLinks source='sandbox' value='https://Example.com:443/private?token=abc#report' />)
    expect(html).toContain('/ti/example.com')
    expect(html).toContain('/cases?investigate=example.com')
    expect(html).toContain('/findings?q=example.com')
    expect(html).toContain('/automation?setup=health&amp;domain=example.com')
    expect(html).not.toMatch(/private|token|abc|#report|embed=/)
    expect(reportDomain('https://user:pass@example.com')).toBe('')
})

test('domain search offers a manual sandbox draft, never an embedded run', () => {
    const html = renderToStaticMarkup(<InvestigationLinks source='ti' value='EXAMPLE.com' />)
    expect(html).toContain('/sandbox?domain=example.com')
    expect(html).not.toContain('embed=')
    expect(sandboxDraft('?domain=Example.com')).toBe('https://example.com')
    expect(sandboxDraft('?domain=example.com&embed=1')).toBe('')
    expect(sandboxDraft('?domain=evil.local')).toBe('')
    for (const value of ['127.0.0.1', 'test.local', 'localhost', 'bad..com', 'bad.com/x', 'bad.com?embed=1', 'x:80', ['example.com']]) {
        expect(investigationDomain(value)).toBe('')
    }
})

test('organization names stay single terms and cannot inject extra parameters', () => {
    const html = renderToStaticMarkup(<InvestigationLinks source='ti' value='A & B' />)
    expect(html).toContain('/watchlists?term=A%20%26%20B#watchlist-editor')
    expect(html).not.toMatch(/sandbox|automation/)
    expect(investigationTerm('a,b')).toBe('')
    expect(investigationTerm('a\nb')).toBe('')
    expect(ensureTerm('one\ntwo', 'TWO')).toBe('one\ntwo')
    expect(ensureTerm('one\ntwo', 'three')).toBe('one\ntwo\nthree')
})

test('search recognizes host, IP and hash without forwarding secrets',()=>{
    for(const [raw,expected] of [['https://news.example.org/a?token=sensitive','news.example.org'],['1.1.1.1','1.1.1.1'],['2001:db8::1','2001%3Adb8%3A%3A1'],['A'.repeat(64),'a'.repeat(64)]]){
        const html=renderToStaticMarkup(<InvestigationLinks source='search' value={raw}/>)
        expect(html).toContain('/findings?q='+expected)
        expect(html).not.toContain('sensitive')
    }
    for(const raw of ['https://name:password@example.org','javascript:alert(1)','not a domain','file:///etc/passwd']){
        expect(renderToStaticMarkup(<InvestigationLinks source='search' value={raw}/>)).toBe('')
    }
})
