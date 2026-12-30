export const runtimeFields = ['workers','cpu','memory','volume','publicHttp','linkedPostgres','linkedRedis']
export type Runtime = { workers: number, cpu: number, memory: number, volume: boolean, publicHttp: boolean,
    linkedPostgres: boolean, linkedRedis: boolean }
export type Variable = { key: string, value: string, secret: boolean }

export function runtime(input: Record<string, unknown>): Runtime | null {
    const { workers = 0, cpu = 0.5, memory = 512, volume = false, publicHttp = false, linkedPostgres = false, linkedRedis = false } = input
    if (typeof workers !== 'number' || !Number.isInteger(workers) || workers < 0 || workers > 4
        || typeof cpu !== 'number' || ![0.25,0.5,1,2].includes(cpu)
        || typeof memory !== 'number' || ![256,512,1024,2048].includes(memory)
        || typeof volume !== 'boolean' || typeof publicHttp !== 'boolean'
        || typeof linkedPostgres !== 'boolean' || typeof linkedRedis !== 'boolean'
        || (linkedPostgres && input.postgres) || (linkedRedis && input.redis)) return null
    return { workers, cpu, memory, volume, publicHttp, linkedPostgres, linkedRedis }
}

const keyPattern = /^APP_[A-Z][A-Z0-9_]{0,47}$/
export function names(raw: unknown): string[] {
    if (raw === undefined) return []
    if (!Array.isArray(raw) || raw.length > 12 || !raw.every(key => typeof key === 'string' && keyPattern.test(key))) {
        throw Error('Invalid variable names')
    }
    return raw
}

export function variables(input: unknown): Variable[] | null {
    if (!Array.isArray(input) || input.length > 12) return null
    const values: Variable[] = []
    for (const entry of input) {
        if (!entry || typeof entry !== 'object' || Object.keys(entry).length !== 3) return null
        const { key, value, secret } = entry
        if (typeof key !== 'string' || !keyPattern.test(key) || key.endsWith('_FILE') || key === 'APP_DATA_DIR'
            || values.some(item => item.key === key) || typeof secret !== 'boolean'
            || typeof value !== 'string' || !value || value.includes('\0') || Buffer.byteLength(value) > 4096) return null
        values.push({ key, value, secret })
    }
    return values
}
