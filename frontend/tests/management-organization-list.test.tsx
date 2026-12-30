import { expect, mock, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import OrganizationList from '../src/app/dashboard/management/organizations/organizationList'

mock.module('@/components/organizations/workspaceProvider', () => ({ useWorkspace: () => ({
    organizationId: 'one',
    organizations: [
        { id: 'one', name: 'Hanasand', lifecycleStatus: 'active' },
        { id: 'two', name: 'Cashflow', lifecycleStatus: 'active' },
    ],
    canSwitchOrganization: true,
}) }))

test('organization table retains creation dates and shows recorded activity with an explicit UTC time', () => {
    const html = renderToStaticMarkup(<OrganizationList asOf={Date.parse('2026-09-29T00:00:00Z')} organizations={[
        { id: 'one', name: 'Hanasand', slug: 'hanasand', status: 'active', member_count: 2, created_at: '2026-09-14T14:42:50Z', last_active_at: '2026-09-19T10:30:00Z' },
        { id: 'two', name: 'Cashflow', slug: 'cashflow', status: 'active', member_count: 1, created_at: '2026-09-14T14:42:50Z', last_active_at: null },
    ]} />)
    expect(html).toContain('<table class="w-full text-left text-sm"><thead class="border-b border-ui-border text-ui-muted"><tr>')
    expect(html).toContain('aria-sort="ascending"')
    expect(html).toContain('aria-label="Sort by Organization, ascending"')
    expect(html).toContain('</thead><tbody><tr class="border-b border-ui-border text-ui-text">')
    expect(html).not.toContain('<tbody class=')
    expect(html).toContain('Created')
    expect(html).toContain('14/09/2026')
    expect(html).toContain('Last active (UTC)')
    expect(html).toContain('dateTime="2026-09-19T10:30:00Z"')
    expect(html).toMatch(/19 Sep(?:t)? 2026(?:,| at) 10:30/)
    expect(html).toContain('No recorded activity')
    expect(html).toContain('aria-current="true"')
    expect(html).toContain('>Current</span>')
    expect(html).not.toContain('href="/organizations?org=one"')
    expect(html).toContain('href="/organizations?org=two"')
})
