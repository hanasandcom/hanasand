import config from '@/config'
import { roleOptions } from '@/app/organizations/constants/options'
import { organizationRoleLabel } from '@/app/organizations/model/labels'
import { requestJson } from '@/app/organizations/model/workspaceApi'

type Membership = NonNullable<User['organization_memberships']>[number]

export function roleChoices(org: Membership) {
    if (org.status !== 'active' || !org.role) return []
    if (org.viewerRole === 'owner') return roleOptions
    if (org.viewerRole === 'admin' && ['content', 'reader', 'member', 'viewer'].includes(org.role)) {
        return roleOptions.filter(role => role === 'content' || role === 'reader')
    }
    return []
}

export async function saveMemberRole(userId: string, org: Membership, role: string, headers: HeadersInit) {
    const path = `${config.url.api}/organizations/${encodeURIComponent(org.id)}/members/${encodeURIComponent(userId)}/role`
    try {
        await requestJson(path, {
            method: 'PATCH', headers,
            body: JSON.stringify({ role, reason: 'Role updated from user management.', requestId: crypto.randomUUID() }),
        })
    } catch (error) {
        const message = error instanceof Error ? error.message : 'Unable to update role.'
        throw new Error(`${org.name} — ${message}`, { cause: error })
    }
}

export function ManagedUserRoles({ user, pending }: { user: User, pending: boolean }) {
    const memberships = user.organization_memberships || []
    return <fieldset disabled={pending} className='grid min-w-0 gap-2'>
        <legend className='mb-2 font-semibold'>Roles</legend>
        {user.account_roles?.length ? <p className='text-ui-muted'>{user.account_roles.join(', ')}</p> : null}
        {!memberships.length && <p className='text-ui-muted'>No organization memberships</p>}
        {memberships.map(org => {
            const options = roleChoices(org)
            const current = org.role || ''
            const label = current ? organizationRoleLabel(current) : '—'
            return <div key={org.id} className='flex items-center justify-between gap-3'>
                <span className='min-w-0 wrap-break-word'>{org.name}</span>
                {options.length ? <select name={`role-${org.id}`} aria-label={`Role in ${org.name}`} defaultValue={current}
                    className='rounded-lg border border-ui-border bg-ui-raised px-3 py-2'>
                    {!options.some(role => role === current) && <option value={current}>{label}</option>}
                    {options.map(role => <option key={role} value={role}>{organizationRoleLabel(role)}</option>)}
                </select> : <span className='text-ui-muted'>{label}</span>}
            </div>
        })}
    </fieldset>
}
