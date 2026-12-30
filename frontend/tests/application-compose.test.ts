import { expect, test } from 'bun:test'
import { composeFiles, initialPlan, planError, readPlan } from '../src/app/dashboard/applications/composePlan'

test('start with loopback and a single published gateway, never publish individual workers', () => {
    const files = composeFiles(initialPlan(3030), 'demo')
    const config = files['docker-compose.yml']
    expect(config).toContain('"127.0.0.1:3030:80"')
    expect(config.match(/ports:/g)).toHaveLength(1)
    expect(config).toContain('replicas: 2')
    expect(config).not.toContain('container_name')
    expect(config).not.toContain('POSTGRES')
    expect(files['hanasand-gateway.conf']).toContain('server web:3030 resolve')
    expect(files['hanasand-gateway.conf']).toContain('resolver 127.0.0.11')
    expect(files['hanasand-gateway.conf']).toContain('least_conn')
})

test('full plan shares healthy dependencies and keeps secrets outside generated files', () => {
    const plan = { ...initialPlan(8080), expose: true, postgres: true, redis: true,
        container: '5000', replicas: 6, workers: 4, path: '/ready' }
    const files = composeFiles(plan, 'sample-app')
    const config = files['docker-compose.yml']
    expect(config).toContain('"8080:80"')
    expect(config).toContain('worker:')
    expect(config).toContain('Dockerfile.worker')
    expect(config).toContain('replicas: 6')
    expect(config).toContain('replicas: 4')
    expect(config.match(/condition: service_healthy/g)).toHaveLength(4)
    expect(config).toContain('db_data:/var/lib/postgresql/data')
    expect(config).toContain('/etc/hanasand/sample-app/db-password')
    expect(config).not.toContain('POSTGRES_PASSWORD:')
    expect(config).toContain('http://127.0.0.1/ready')
    expect(files['hanasand-gateway.conf']).toContain('server web:5000 resolve')
    expect(readPlan(files['hanasand-plan.json'])).toEqual(plan)
})

test('reject invalid settings before importing or rendering config', () => {
    for (const override of [{ replicas: 7 }, { workers: -1 }, { replicas: 1.5 }, { workers: '2' },
        { redis: 1 }, { postgres: [] }, { expose: 'false' }, { path: '//other' }, { path: '/a/../b' },
        { path: '/bad?x=1' }, { path: '/bad\nconfig' }, { port: '65536' }, { port: ' 23' }, { container: '0' }]) {
        const settings = { ...initialPlan(), ...override }
        expect(() => readPlan(JSON.stringify({ schema: 'hanasand-compose-v1', settings }))).toThrow()
    }
    expect(() => composeFiles(initialPlan(), '../other')).toThrow()
    expect(planError({ ...initialPlan(), path: '/api/health' })).toBe('')
})

test('accept only known plan fields and reject unknown schema versions', () => {
    const settings = { ...initialPlan(), other: 'ignored' }
    expect(readPlan(JSON.stringify({ schema: 'hanasand-compose-v1', settings }))).toEqual(initialPlan())
    expect(() => readPlan(JSON.stringify({ schema: 'unknown', settings }))).toThrow()
})
