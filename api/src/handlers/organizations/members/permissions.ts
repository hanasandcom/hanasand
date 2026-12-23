import type { OrganizationRole } from '#utils/organizations.ts'

export function removalPermissionError(actorRole: OrganizationRole | undefined, targetRole: OrganizationRole) {
    if (actorRole === 'owner') return null
    if (actorRole === 'admin' && ['content', 'reader', 'member', 'viewer'].includes(targetRole)) return null
    if (actorRole === 'admin') return 'Organization admins can only remove Content and Reader members.'
    return 'Only organization owners and admins can remove members.'
}

export function roleUpdatePermissionError(actorRole: OrganizationRole | undefined, targetRole: OrganizationRole, newRole: OrganizationRole) {
    if (actorRole === 'owner') return null
    if (actorRole === 'admin' && ['content', 'reader', 'member', 'viewer'].includes(targetRole)
        && ['content', 'reader'].includes(newRole)) return null
    if (actorRole === 'admin') return 'Organization admins can only switch members between Content and Reader.'
    return 'Only organization owners and admins can update member roles.'
}
