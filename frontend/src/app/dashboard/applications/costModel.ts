import type { UsageData } from '../subscription/usage'

type Status = Partial<Pick<UsageData, 'spend' | 'quotas'>>

function valid(value: unknown): value is number {
    return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

export function accountCost(data: Status | null, newPreview: boolean) {
    const spend = data?.spend
    const compute = Array.isArray(data?.quotas) ? data.quotas.find(row => row?.key === 'compute') : undefined
    const recurring = spend?.unknown === false && valid(spend.recurring)
        ? spend.recurring.toLocaleString('en-GB') + ' kr/month in recurring account charges'
        : 'Account total unavailable'
    const used = compute?.used
    const limit = compute?.limit
    if (!valid(used) || !valid(limit)) return { recurring, capacity: 'VM allowance unavailable' }
    const usage = used + ' of ' + limit + ' VM slots used'
    if (!newPreview) return { recurring, capacity: usage }
    return {
        recurring,
        capacity: used >= limit ? usage + ' · Free a slot before creating a preview.'
            : usage + ' · ' + (limit - used - 1) + ' left after this preview'
    }
}
