import { describe, expect, test } from 'bun:test'
import {
    publicRuntimeConfigForPage,
    publicRuntimeValue,
} from '../src/utils/publicRuntimeConfig'

describe('public runtime config', () => {
    test('reads public values from the server process at request time', () => {
        const key = 'NEXT_PUBLIC_API'
        const previous = process.env[key]
        process.env[key] = 'https://runtime.example/api'
        try {
            expect(publicRuntimeValue(key)).toBe('https://runtime.example/api')
            expect(publicRuntimeConfigForPage()[key]).toBe('https://runtime.example/api')
        } finally {
            if (previous === undefined) delete process.env[key]
            else process.env[key] = previous
        }
    })

    test('exposes only the declared public runtime keys', () => {
        const config = publicRuntimeConfigForPage()
        expect(config.NEXT_PUBLIC_API).toBeDefined()
        expect('DATABASE_URL' in config).toBe(false)
        expect('FRONTEND_INTERNAL_API' in config).toBe(false)
    })
})
