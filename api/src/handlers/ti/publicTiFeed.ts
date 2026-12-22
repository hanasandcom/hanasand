export function feedPageLimit(authenticated: boolean, entitlement?: unknown) {
    if (!authenticated) return 4
    const numeric = Number(entitlement)
    return [1000, 2000, 5000, 10000].includes(numeric) ? numeric / 25 : 20
}
