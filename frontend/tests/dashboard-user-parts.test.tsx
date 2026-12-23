import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import DashboardUserOrganizations from '../src/components/users/dashboardUserOrganizations'

test('user organization popover only links memberships the viewer may access', () => {
    const html = renderToStaticMarkup(<DashboardUserOrganizations
        userName='Ada Example'
        accessibleOrganizationIds={['org-active']}
        organizations={[
            { id: 'org-active', name: 'Available', slug: 'available', status: 'active' },
            { id: 'org-inactive', name: 'Archived', slug: 'archived', status: 'active' },
            { id: 'org-suspended', name: 'Suspended', slug: 'suspended', status: 'suspended' },
        ]}
    />)

    expect(html).toContain('Show 3 organizations for Ada Example')
    expect(html).toContain('href="/organizations?organizationId=org-active"')
    expect(html).not.toContain('href="/organizations?organizationId=org-inactive"')
    expect(html).not.toContain('href="/organizations?organizationId=org-suspended"')
})

test('role controls follow the viewer’s permissions in each active organization', async () => {
    const { roleChoices, ManagedUserRoles } = await import('../src/components/users/managedUserRoles')
    const org = { id: 'a', slug: null, name: 'Example', status: 'active', role: 'reader', viewerRole: 'owner' }
    expect(roleChoices(org)).toEqual(['admin', 'content', 'reader'])
    expect(roleChoices({ ...org, viewerRole: 'admin' })).toEqual(['content', 'reader'])
    expect(roleChoices({ ...org, viewerRole: 'admin', role: 'owner' })).toEqual([])
    expect(roleChoices({ ...org, viewerRole: 'admin', role: 'admin' })).toEqual([])
    expect(roleChoices({ ...org, viewerRole: 'content' })).toEqual([])
    expect(roleChoices({ ...org, status: 'inactive' })).toEqual([])
    expect(roleChoices({ ...org, viewerRole: undefined })).toEqual([])
    const user = { id: 'user', name: 'Test', avatar: '', organization_memberships: [
        org, { ...org, id: 'b', viewerRole: 'reader', name: 'Other' },
    ] }
    const html = renderToStaticMarkup(<ManagedUserRoles user={user} pending={false} />)
    expect(html).toContain('Role in Example')
    expect(html).toContain('Other')
    expect(html).not.toContain('Role in Other')
})
