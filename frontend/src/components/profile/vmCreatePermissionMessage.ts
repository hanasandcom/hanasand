export function vmCreatePermissionMessage(hasOrganizationContext: boolean, unavailable: boolean, loading: boolean) {
    if (!hasOrganizationContext) return ''
    if (unavailable) return 'Organization access could not be checked. Reload to try again.'
    if (loading) return 'Checking organization access…'
    return ''
}
