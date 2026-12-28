import type { SQL } from 'bun'

let pool: SQL | undefined

export function webStorage() {
    if (process.env.THESIS_CODE_LIVE_TEST === '1' && process.env.REVIEW_TEST_DATABASE_URL) {
        const { SQL } = process.getBuiltinModule('bun') as typeof import('bun')
        return pool ??= new SQL(process.env.REVIEW_TEST_DATABASE_URL)
    }
    if (!process.env.WEB_STORAGE_PASSWORD) throw new Error('Web storage is not configured.')
    const { SQL } = process.getBuiltinModule('bun') as typeof import('bun')
    return pool ??= new SQL({
        hostname: 'postgres', username: 'web_downloads', database: 'hanasand',
        password: process.env.WEB_STORAGE_PASSWORD, max: 4, connectionTimeout: 5,
    })
}
