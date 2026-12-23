import { expect, mock, test } from 'bun:test'
import { createElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

let currentUserActive = true
let includeNameCookie = true
const fetchCalls: Array<{ id?: string, token?: string, cache?: RequestCache }> = []
mock.module('next/headers', () => ({
    cookies: async () => ({ get: (name: string) => {
        if (name === 'name' && !includeNameCookie) return undefined
        return { value: ({ name: 'Admin', id: 'admin', access_token: 'token' } as Record<string, string>)[name] }
    } }),
}))
mock.module('next/navigation', () => ({
    redirect: (path: string) => { throw new Error(`Unexpected redirect: ${path}`) },
    useRouter: () => ({ push() {}, refresh() {} }),
}))
mock.module('next/link', () => ({
    default: ({ href, children, className }: { href: string, children: ReactNode, className?: string }) =>
        createElement('a', { href, className }, children),
}))
mock.module('@/utils/users/fetchUsers', () => ({
    default: async (input: { id?: string, token?: string, cache?: RequestCache }) => {
        fetchCalls.push(input)
        return [
            {
                id: 'admin', name: 'Admin', avatar: '', active: currentUserActive,
                organization_memberships: [
                    { id: 'org-allowed', name: 'Allowed', slug: 'allowed', status: 'active' },
                    { id: 'org-inactive', name: 'Inactive', slug: 'inactive', status: 'inactive' },
                    { id: 'org-pending', name: 'Pending', slug: 'pending', status: 'pending' },
                ],
            },
            {
                id: 'target', name: 'Target', avatar: '', active: true,
                organization_memberships: [
                    { id: 'org-allowed', name: 'Allowed', slug: 'allowed', status: 'active' },
                    { id: 'org-inactive', name: 'Inactive', slug: 'inactive', status: 'active' },
                    { id: 'org-pending', name: 'Pending', slug: 'pending', status: 'active' },
                ],
            },
        ]
    },
}))

const { default: Page } = await import('../src/app/dashboard/management/users/page')
const { default: Users } = await import('../src/components/users/users')
const { default: UsersList } = await import('../src/components/users/usersList')

async function organizationLinks() {
    fetchCalls.length = 0
    const page = await Page()
    const usersElement = findElement(page, Users)
    if (!usersElement) throw new Error('Management users page did not render Users')
    const panel = await Users(usersElement.props as Parameters<typeof Users>[0])
    const listElement = findElement(panel, UsersList)
    if (!listElement) throw new Error('Users did not render UsersList')
    const html = renderToStaticMarkup(panel)
    return {
        accessibleOrganizationIds: (listElement.props as Parameters<typeof UsersList>[0]).accessibleOrganizationIds,
        links: [...html.matchAll(/<a href="([^"]*\/organizations\?organizationId=[^"]*)"/g)].map((match) => match[1]),
        fetchCalls,
    }
}

function findElement(node: ReactNode, component: ReactElement['type']): ReactElement | null {
    if (!isValidElement(node)) return null
    if (node.type === component) return node
    const children = (node.props as { children?: ReactNode }).children
    for (const child of Array.isArray(children) ? children : [children]) {
        const found = findElement(child, component)
        if (found) return found
    }
    return null
}

test('management users links only organizations in the active current-user memberships', async () => {
    currentUserActive = true
    expect(await organizationLinks()).toEqual({
        accessibleOrganizationIds: ['org-allowed'],
        links: ['/organizations?organizationId=org-allowed', '/organizations?organizationId=org-allowed'],
        fetchCalls: [{ id: 'admin', token: 'token', cache: 'no-store' }],
    })
})

test('inactive current user receives no accessible organization links', async () => {
    currentUserActive = false
    expect(await organizationLinks()).toEqual({
        accessibleOrganizationIds: [],
        links: [],
        fetchCalls: [{ id: 'admin', token: 'token', cache: 'no-store' }],
    })
})

test('management users still redirects when the name cookie is missing', async () => {
    includeNameCookie = false
    fetchCalls.length = 0
    await expect(Page()).rejects.toThrow('Unexpected redirect: /logout?path=/login%3Fpath%3D/dashboard%26expired=true')
    expect(fetchCalls).toEqual([])
})

test('management shows distinct roles, never and edit access per row', () => {
    const user = {
        id: 'sample', name: 'Sample', avatar: '', created_at: '2026-09-01T00:00:00Z', account_roles: ['TI', 'AI', 'Images', 'Infra'],
        organization_memberships: ['content', 'owner', 'admin', 'owner', 'reader'].map((role, index) => ({
            id: String(index), name: role, slug: String(index), status: 'active', role,
        })),
    }
    const render = (can_edit_details: boolean) => renderToStaticMarkup(
        <UsersList users={[{ ...user, can_edit_details }]} accessibleOrganizationIds={[]} />
    )
    const html = render(true)
    expect(html).toContain('Owner, Admin, Content, Reader, TI, AI, Images, Infra')
    expect(html).not.toContain('Owner, Owner')
    expect(html).toContain('01/09/2026')
    expect(html).toContain('>Never<')
    expect(html).toContain('Edit</button>')
    expect(render(false)).not.toContain('Edit</button>')
})
