import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { expect, test } from 'bun:test'
import {
    classifyUnitTest,
    getDatabaseRunNotice,
    getPostgresFilterPortError,
    isTaskEnabledByDefault,
} from '../../scripts/test-runner-policy.ts'
import {
    discoverTestTasks,
    discoverUnitTestSuites,
    parseSelectedTaskIds,
} from '../../scripts/test-runner-tasks.ts'

test('filter suites derive their database and port requirements from folders', async () => {
    const tasks = await discoverTestTasks()
    const filterTasks = tasks.filter(task => task.category === 'filter')

    expect(filterTasks.length).toBeGreaterThan(0)
    for (const task of filterTasks) {
        expect(classifyUnitTest(task.testPath!)).toEqual({
            requiresDatabase: true,
            requiresPostgresFilterPort: true,
        })
    }
})

test('every discovered suite gets its category from its folder', async () => {
    const suites = await discoverUnitTestSuites('tests')

    expect(suites.length).toBeGreaterThan(0)
    for (const suite of suites) {
        expect(classifyUnitTest(suite)).toBeDefined()
        expect(suite.split('/')).toHaveLength(2)
    }
    expect(() => classifyUnitTest('new-database-suite.test.ts')).toThrow(
        'must live in a unit, database, or filter folder',
    )
})

test('runner catalog keeps smoke checks discoverable and explicitly selectable', async () => {
    const tasks = await discoverTestTasks()
    const notes = tasks.find(task => task.id === 'notes')

    expect(notes).toBeDefined()
    expect(parseSelectedTaskIds(['--only=notes,organizations', '--other=value']))
        .toEqual(new Set(['notes', 'organizations']))
})

test('unit suites stay in the safe default runner while database suites remain opt-in', () => {
    expect(classifyUnitTest('unit/analyze-cdn-refresh-ingest.test.ts')).toEqual({
        requiresDatabase: false,
        requiresPostgresFilterPort: false,
    })
    expect(isTaskEnabledByDefault(undefined, {})).toBe(true)
    expect(isTaskEnabledByDefault('database', {})).toBe(false)
    expect(isTaskEnabledByDefault('database', { RUN_DB_TESTS: '1' })).toBe(true)
    expect(classifyUnitTest('database/account-deletion-postgres.test.ts')).toEqual({
        requiresDatabase: true,
        requiresPostgresFilterPort: false,
    })
    expect(classifyUnitTest('filter/account-deletion-purge-postgres.test.ts')).toEqual({
        requiresDatabase: true,
        requiresPostgresFilterPort: true,
    })
    expect(classifyUnitTest('database/log-phrase-search-postgres.test.ts')).toEqual({
        requiresDatabase: true,
        requiresPostgresFilterPort: false,
    })
})

test('default runner notice explains database and PostgreSQL-filter setup', async () => {
    const tasks = await discoverTestTasks()
    const databaseTasks = tasks.filter(task => task.requires === 'database')
    const notice = getDatabaseRunNotice(tasks, false)

    expect(notice).toContain(`Excluded database-required suites (${databaseTasks.length}`)
    expect(notice).toContain('Set RUN_DB_TESTS=1 to include database-required suites.')
    expect(notice).toContain('POSTGRES_FILTER_TEST_PORT')
    expect(notice).toContain('run bun run test:postgres-filter for that group')
    expect(getDatabaseRunNotice(tasks, true)).toBeNull()
    expect(getDatabaseRunNotice([{ id: 'unit-test' }], false)).toBeNull()
})

test('package script selects the PostgreSQL-filter folder', () => {
    const packageJson = JSON.parse(readFileSync('package.json', 'utf8')) as {
        scripts: Record<string, string>
    }

    expect(packageJson.scripts['test:postgres-filter']).toBe(
        'RUN_DB_TESTS=1 bun scripts/index.ts --category=filter',
    )
})

test('phrase-search PostgreSQL coverage has a narrow opt-in runner command', () => {
    const packageJson = JSON.parse(readFileSync('package.json', 'utf8')) as {
        scripts: Record<string, string>
    }

    expect(packageJson.scripts['test:log-phrase-search-postgres']).toBe(
        'RUN_DB_TESTS=1 LOG_PIPELINE_TEST_DATABASE=1 bun scripts/index.ts --only=log-phrase-search-postgres',
    )
})

test('selected filter tasks require a valid local PostgreSQL port', () => {
    const tasks = [{ id: 'analysis-policy-migration', requiresPostgresFilterPort: true }]

    expect(getPostgresFilterPortError(tasks, undefined)).toContain('POSTGRES_FILTER_TEST_PORT')
    expect(getPostgresFilterPortError(tasks, '')).toContain('POSTGRES_FILTER_TEST_PORT')
    expect(getPostgresFilterPortError(tasks, '1023')).toContain('1024-65535')
    expect(getPostgresFilterPortError(tasks, '65536')).toContain('1024-65535')
    expect(getPostgresFilterPortError(tasks, 'not-a-port')).toContain('1024-65535')
    expect(getPostgresFilterPortError(tasks, '5432')).toBeNull()
    expect(getPostgresFilterPortError([{ id: 'ordinary-unit' }], undefined)).toBeNull()
})

test('package preflight rejects a missing port before starting selected suites', async () => {
    const environment = Object.fromEntries(
        Object.entries(process.env).filter(([key]) => key !== 'POSTGRES_FILTER_TEST_PORT'),
    ) as Record<string, string>
    const filterTasks = (await discoverTestTasks())
        .filter(task => task.category === 'filter')
    delete environment.RUN_DB_TESTS

    const result = spawnSync(process.execPath, ['run', 'test:postgres-filter'], {
        cwd: process.cwd(),
        env: environment,
        encoding: 'utf8',
    })
    const output = `${result.stdout}\n${result.stderr}`

    expect(result.status).not.toBe(0)
    expect(output).toContain('PostgreSQL-filter test tasks selected:')
    expect(output).toContain('POSTGRES_FILTER_TEST_PORT')
    expect(output).toMatch(/disposable local PostgreSQL\s+instance with a postgres_filter_test database/)
    expect(output).toContain('it does not connect to PostgreSQL')
    expect(output).not.toContain('[api:test] API behavior:')
    for (const task of filterTasks) expect(output).toContain(task.id)
})
