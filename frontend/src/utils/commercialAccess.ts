export const commercialAccessPlans = [
    {
        id: 'threat-intelligence',
        name: 'Threat Intelligence',
        priceNok: 199,
        quota: '100 searches per day',
        summary: 'Search actors, domains, companies, and current public intelligence.',
        features: ['Threat actor profiles', 'Current intelligence results', 'API access', 'Saved searches'],
    },
    {
        id: 'monitoring',
        name: 'Dark Web Monitoring',
        priceNok: 499,
        quota: '25 watch terms',
        summary: 'Monitor relevant public intelligence and turn matches into alerts and cases.',
        features: ['Customer watchlists', 'Evidence-backed alerts', 'Case workflow', 'Source health and freshness'],
    },
] as const

export const containerAccessPlans = [
    { id: 'failover', name: 'Automatic failover', priceNok: 49, summary: 'Optional upgrade: keep a standby copy on the other host and switch hosts with a verified container transfer.' },
] as const
