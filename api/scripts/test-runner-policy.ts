export type UnitTestCategory = 'unit' | 'database' | 'filter'

export const unitTestCategories: UnitTestCategory[] = ['unit', 'database', 'filter']

const categoryPolicy: Record<
    UnitTestCategory,
    { requiresDatabase: boolean; requiresPostgresFilterPort: boolean }
> = {
    unit: { requiresDatabase: false, requiresPostgresFilterPort: false },
    database: { requiresDatabase: true, requiresPostgresFilterPort: false },
    filter: { requiresDatabase: true, requiresPostgresFilterPort: true },
}

export function classifyUnitTest(relativePath: string) {
    const [category, ...suitePath] = relativePath.replaceAll('\\', '/').split('/')
    const policy = categoryPolicy[category as UnitTestCategory]
    if (!policy || suitePath.length === 0 || !/\.test\.(ts|mjs)$/.test(suitePath.at(-1) ?? '')) {
        throw new Error(`API test suite must live in a unit, database, or filter folder: ${relativePath}`)
    }
    return policy
}

export function parseSelectedCategories(args: string[]) {
    const categories = new Set<UnitTestCategory>()
    for (const arg of args) {
        if (!arg.startsWith('--category=')) continue
        for (const value of arg.slice('--category='.length).split(',')) {
            const category = value.trim()
            if (unitTestCategories.includes(category as UnitTestCategory)) {
                categories.add(category as UnitTestCategory)
            } else {
                throw new Error(`Unknown API test category: ${category}`)
            }
        }
    }
    return categories
}

export function isTaskEnabledByDefault(
    requires: 'server' | 'database' | 'network' | 'playwright' | undefined,
    environment: Record<string, string | undefined>,
) {
    if (requires === 'database') return environment.RUN_DB_TESTS === '1'
    if (requires === 'server') return environment.RUN_SERVER_TESTS === '1'
    if (requires === 'network') return environment.RUN_NETWORK_TESTS === '1'
    if (requires === 'playwright') return environment.RUN_E2E === '1' || environment.RUN_PLAYWRIGHT === '1'
    return true
}

export type RunnerTask = {
    id: string
    category?: UnitTestCategory
    requires?: 'server' | 'database' | 'network' | 'playwright'
    requiresDatabase?: boolean
    requiresPostgresFilterPort?: boolean
}

export function getDatabaseRunNotice(tasks: readonly RunnerTask[], databaseModeEnabled: boolean) {
    const databaseTasks = tasks.filter(task =>
        task.requires === 'database' || task.requiresDatabase || task.requiresPostgresFilterPort,
    )
    if (databaseModeEnabled || databaseTasks.length === 0) return null
    const filterTaskCount = databaseTasks.filter(task => task.requiresPostgresFilterPort).length

    return [
        `Excluded database-required suites (${databaseTasks.length}; not run in this default run):`,
        databaseTasks.map(task => task.id).join(', '),
        'Set RUN_DB_TESTS=1 to include database-required suites.',
        ...(filterTaskCount > 0 ? [
            `The ${filterTaskCount} PostgreSQL-filter suites also require POSTGRES_FILTER_TEST_PORT`,
            'to point to a disposable local PostgreSQL instance with a postgres_filter_test database;',
            'run bun run test:postgres-filter for that group.',
        ] : []),
    ].join('\n')
}

export function getPostgresFilterPortError(tasks: readonly RunnerTask[], port: string | undefined) {
    const selectedFilterTasks = tasks.filter(task => task.requiresPostgresFilterPort)
    if (selectedFilterTasks.length === 0 || isValidPostgresPort(port)) return null

    return [
        `PostgreSQL-filter test task${selectedFilterTasks.length === 1 ? '' : 's'} selected:`,
        selectedFilterTasks.map(task => task.id).join(', '),
        'Set POSTGRES_FILTER_TEST_PORT to the port (1024-65535) of a disposable local PostgreSQL',
        'instance with a postgres_filter_test database.',
        'This preflight validates the port value only; it does not connect to PostgreSQL.',
    ].join('\n')
}

function isValidPostgresPort(port: string | undefined) {
    if (!port || !/^\d+$/.test(port)) return false
    const value = Number(port)
    return Number.isInteger(value) && value >= 1024 && value <= 65535
}
