type Organization = { status: string, member_count: number, created_at: string, last_active_at: string | null }

export const segments = {
    created: 'Created',
    team: 'Two or more members',
    returned: 'Activity after 7 days',
    quiet: 'No activity after 7 days',
}

export type Segment = keyof typeof segments
const day = 86400000

export function cohort<T extends Organization>(rows: T[], now: number, days: number, offset = 0) {
    const end = now - offset * days * day
    const start = end - days * day
    const created = rows.filter(row => {
        const time = Date.parse(row.created_at)
        return row.status === 'active' && time > start && time <= end
    })
    const team = created.filter(row => Number(row.member_count) >= 2)
    const eligible = created.filter(row => Date.parse(row.created_at) + 7 * day <= now)
    const returned: T[] = []
    const quiet: T[] = []
    for (const row of eligible) {
        const at = Date.parse(row.last_active_at ?? '')
        if (row.last_active_at === null) quiet.push(row)
        else if (at >= Date.parse(row.created_at) && at <= now) {
            if (at >= Date.parse(row.created_at) + 7 * day) returned.push(row)
            else quiet.push(row)
        }
    }
    return { created, team, returned, quiet, eligible: returned.length + quiet.length, start, end }
}

type Snapshot = ReturnType<typeof cohort>

export function percentage(value: number, total: number) {
    return total ? Math.round(value / total * 100) + '%' : '—'
}

export function exportCohorts(snapshots: Snapshot[]) {
    return [
        'created_after_utc,created_through_utc,active_organizations,multi_member,' +
            'eligible_for_week_one,activity_after_week_one,no_activity_after_week_one',
        ...snapshots.map(s => [
            new Date(s.start).toISOString(), new Date(s.end).toISOString(), s.created.length,
            s.team.length, s.eligible, s.returned.length, s.quiet.length,
        ].join(',')),
    ].join('\r\n')
}
