import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import MonitoringGuide from '../src/app/developers/monitoringGuide'
import { eventExample } from '../src/app/developers/eventExample'
import PackageBuilder from '../src/app/pricing/packageBuilder'
import EventSolutionPage from '../src/app/solutions/security-monitoring/page'

test('security monitoring leads to a scoped event intake example and case review', () => {
    const solution = renderToStaticMarkup(<EventSolutionPage />)
    const guide = renderToStaticMarkup(<MonitoringGuide />)
    expect(solution).toContain('href="/developers#security-monitoring"')
    expect(guide).toContain('id="security-monitoring"')
    expect(guide).toContain('href="#api-access"')
    expect(guide).toContain('href="/cases"')
    expect(guide).toContain('ingestion_id')
    expect(eventExample).toContain('https://api.hanasand.com/mill')
    expect(eventExample).toContain('X-API-Key: $HANASAND_API_KEY')
    expect(eventExample).toContain('date -u')
})

test('the package summary links to tools before customization and preserves test billing disclosure', () => {
    const summary = renderToStaticMarkup(<PackageBuilder testMode />).split('<details')[0]
    for (const target of ['/s', '/download', '/vms', '/logs/search', '/sandbox', '/test', '/ti', '/findings', '/solutions/scanner']) {
        expect(summary).toContain('href="' + target + '"')
    }
    expect(summary).toContain('Stripe test mode · No real payments')
    expect(summary).toContain('searches / day')
    expect(summary).toContain('watch terms')
})
