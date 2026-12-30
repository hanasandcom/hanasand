import { runtime, runtimeFields, variables, names, type Runtime } from './runtime.ts'
export type Settings = Runtime & { port: number, container: number, path: string, postgres: boolean, redis: boolean }
export type Target = { vm: string, service: string, port: string }
const hex = /^[a-f0-9]{64}$/
const port = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0 && v <= 65535
const count = (v: unknown): v is number => port(v) && v <= 6
const fields = (obj: object, allowed: string[]) => Object.keys(obj).every(key => allowed.includes(key))

export function settings(raw: unknown): Settings | null {
    if (!raw || typeof raw !== 'object' || !fields(raw,['port','container','path','postgres','redis',...runtimeFields])) return null
    const { port: published, container, path, postgres, redis } = raw as Settings
    if (!port(published) || published < 1024 || !port(container) || typeof path !== 'string'
        || !/^\/[a-zA-Z0-9._~/-]{0,127}$/.test(path) || /\/\/|(?:^|\/)\.{1,2}(?:\/|$)/.test(path)
        || typeof postgres !== 'boolean' || typeof redis !== 'boolean') return null
    const options = runtime(raw as Record<string, unknown>)
    return options && { port: published, container, path, postgres, redis, ...options }
}

export function safeTarget(target: Target) {
    return /^[a-z][a-z0-9-]{0,61}[a-z0-9]$/.test(target.vm) && !target.vm.startsWith('preview-')
        && /^[a-z0-9][a-z0-9-]{0,47}$/.test(target.service) && /^[1-9]\d{0,4}$/.test(target.port) && port(Number(target.port))
}

export function command(raw: unknown, target: Target) {
    if (!safeTarget(target) || !raw || typeof raw !== 'object') return null
    const { action, version, confirm, replicas, plan } = raw as Record<string, unknown>
    if (action === 'inspect' && fields(raw,['action'])) return { action } as const
    if (!fields(raw,['action','version','confirm','replicas','plan','variables']) || typeof version !== 'string' || !hex.test(version)) return null
    if (action !== 'deploy' && action !== 'configure' && 'variables' in raw) return null
    const suffix = target.service + ' on ' + target.vm
    if (action === 'stop' || action === 'resume' || action === 'follow' || action === 'unfollow') {
        if (plan !== undefined || replicas !== undefined || confirm !== action + ' ' + suffix) return null
        return { action, version } as const
    }
    if (!count(replicas) || (action !== 'scale' && action !== 'deploy' && action !== 'configure')) return null
    if (action === 'scale') {
        if (plan !== undefined || confirm !== 'scale ' + suffix + ' to ' + replicas) return null
        return { action, version, replicas } as const
    }
    const config = settings(plan)
    const values = variables('variables' in raw ? raw.variables : [])
    if (!config || !values || config.port === Number(target.port)) return null
    const exposure = config.publicHttp ? ' public HTTP' : ''
    if (confirm !== action + ' ' + suffix + ' at ' + config.port + exposure) return null
    return { action, version, replicas, plan: config, variables: values } as const
}

export type Command = NonNullable<ReturnType<typeof command>> |
    { action: 'advance', image: string, previous: string, stack: string, version: string }
export function reading(text: string) {
    const row = JSON.parse(text)
    if (!row || typeof row.version !== 'string' || !hex.test(row.version)
        || typeof row.image !== 'string' || !/^sha256:[0-9a-f]{64}$/.test(row.image)) throw Error('Missing image identity')
    const plan = settings(row.plan)
    if ((row.plan !== null && !plan) || (plan && !count(row.replicas)) || !Number.isInteger(row.running)
        || row.running < 0 || row.running > 6 || typeof row.ready !== 'boolean' || typeof row.stopped !== 'boolean'
        || !['none','deploy','configure','scale','stop','resume','advance','rollback'].includes(row.operation)
        || !['none','pending','failed','completed'].includes(row.outcome)) throw Error('Malformed Compose state')
    const workers = row.workers ?? 0
    if (!Number.isInteger(workers) || workers < 0 || workers > 4) throw Error('Invalid worker status')
    const stack = typeof row.stack==='string' && hex.test(row.stack) ? row.stack : null
    return { stack, workers, envNames: names(row.envNames), secretNames: names(row.secretNames),
        version: row.version as string, image: row.image as string, plan,
        running: row.running as number, replicas: plan ? Number(row.replicas) : 0, ready: row.ready as boolean,
        stopped: row.stopped as boolean, operation: String(row.operation), outcome: String(row.outcome) }
}
