interface Readiness {
    organizationId?: string
    activeMemberCount?: number
    pendingInviteCount?: number
    readinessProof?: {
        counts?: { activeWatchlistTermCount?: number }
        readiness?: { organizationCanGenerateAlerts?: boolean }
    }
}

type Destination = { id: string, status?: string }
type Health = { orgId: string, destinationId: string, ready: boolean, liveDeliveryEnabled: boolean }

export function activationSteps(org: string, data?: Readiness, endpoints?: Destination[], health?: Health[]) {
    const scoped = org && data?.organizationId === org ? data : undefined
    const members = scoped?.activeMemberCount
    const terms = scoped?.readinessProof?.counts?.activeWatchlistTermCount
    const enabled = scoped?.readinessProof?.readiness?.organizationCanGenerateAlerts
    const active = endpoints?.filter(row => row?.status === 'active')
    const readiness = active?.map(destination => health?.find(row =>
        row?.orgId === org && row.destinationId === destination.id))
    const verified = readiness?.some(row => row?.ready === true && row.liveDeliveryEnabled === true)
    const blocked = readiness?.every(row => row?.ready === false || row?.liveDeliveryEnabled === false)
    return [
        {
            title: 'Monitor a company or supplier', href: '/organizations/watchlists',
            done: typeof terms === 'number' ? terms > 0 : undefined,
            detail: terms ? terms + ' active watch terms' : 'Add a company name, brand or domain.',
        },
        {
            title: 'Check alert eligibility', href: '/organizations/settings',
            done: typeof enabled === 'boolean' ? enabled : undefined,
            detail: enabled ? 'Organization policy allows alert generation.' : 'Review the organization policy and active terms.',
        },
        {
            title: 'Connect a destination', href: '/integrations',
            done: active && active.length > 0,
            detail: active?.length ? active.length + ' active destinations' : 'Configure where alerts should be sent.',
        },
        {
            title: 'Verify delivery readiness', href: '/integrations',
            done: verified ? true : blocked ? false : undefined,
            detail: 'Check the configuration and delivery history for an active destination.',
        },
        {
            title: 'Bring in a teammate', href: '/organizations/team',
            done: typeof members === 'number' ? members > 1 : undefined,
            detail: scoped ? (members ?? 0) + ' active members · ' + (scoped.pendingInviteCount ?? 0) + ' pending invites'
                : 'Review team membership.',
            optional: true,
        },
    ]
}
