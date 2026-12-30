type Account = {
    name: string
    plan: string
    revenue: number
    instances: number
    tokens: number
    subscriptions: number
    missing: number
}

export const rates = { instance: 8, millionTokens: 2, payment: 0.041, fixed: 2, overhead: 5 }

export function calculate(account: Account) {
    const infrastructure = account.instances * rates.instance
    const ai = account.tokens * rates.millionTokens / 1_000_000
    const fees = account.revenue * rates.payment + account.subscriptions * rates.fixed
    const overhead = account.subscriptions ? rates.overhead : 0
    const cost = infrastructure + ai + fees + overhead
    return { ...account, infrastructure, ai, fees, overhead, cost, profit: account.missing ? null : account.revenue - cost }
}

function combined(name: string, accounts: Account[]) {
    const sum = (key: Exclude<keyof Account, 'name' | 'plan'>) => accounts.reduce((total, row) => total + row[key], 0)
    const summary = calculate({
        name, plan: name, revenue: sum('revenue'), instances: sum('instances'), tokens: sum('tokens'),
        subscriptions: sum('subscriptions'), missing: sum('missing'),
    })
    const customers = accounts.filter(row => row.subscriptions).length
    const overhead = customers * rates.overhead
    const cost = summary.cost - summary.overhead + overhead
    return { ...summary, customers, overhead, cost, profit: summary.missing ? null : summary.revenue - cost }
}

export function portfolio(rows: Account[]) {
    const plans = new Map<string, Account[]>()
    for (const row of rows) {
        const members = plans.get(row.plan) ?? []
        members.push(row)
        plans.set(row.plan, members)
    }
    const accounts = rows.map(calculate).sort((a, b) => b.revenue - a.revenue || b.cost - a.cost)
    return {
        rates, accounts, total: combined('Total', rows),
        plans: Array.from(plans, ([name, members]) => combined(name, members)).sort((a, b) => b.revenue - a.revenue),
    }
}
