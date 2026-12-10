/// <reference types="bun-types" />

import { describe, expect, it } from 'bun:test'
import { NextRequest } from 'next/server'
import { proxy } from '../src/proxy'
import { identityAuthUrl } from '../src/utils/auth/identityRedirect'

type IdentityRedirectCase = readonly [path: string, page: 'login' | 'signup', returnPath: string]

describe('Identity auth entry redirects', () => {
    const redirectCases: IdentityRedirectCase[] = [
        ['/login?path=%2Forganizations', 'login', '/organizations'],
        ['/login?mode=signup&path=%2Forganizations', 'signup', '/organizations'],
        ['/signup?path=%2Forganizations', 'signup', '/organizations'],
        ['/register?path=%2Forganizations', 'signup', '/organizations'],
    ]

    it.each(redirectCases)('returns a direct redirect for %s', async (path, page, returnPath) => {
        const response = await proxy(new NextRequest(`https://hanasand.com${path}`))

        expect(response.status).toBe(307)
        expect(response.headers.get('location')).toBe(identityAuthUrl(page, returnPath))
    })

    it('sends localhost sign-in to Identity and returns to the Hanasand app path', async () => {
        for (const origin of ['http://localhost:3000', 'http://127.0.0.1:3000']) {
            const login = await proxy(new NextRequest(`${origin}/login?path=%2Fstudio%2Fmusic`))
            expect(login.status).toBe(307)
            expect(login.headers.get('location')).toBe(
                identityAuthUrl('login', '/studio/music', 'localhost:3000'),
            )

            const signup = await proxy(new NextRequest(`${origin}/signup?path=%2Fstudio%2Fmusic`))
            expect(signup.status).toBe(307)
            expect(signup.headers.get('location')).toBe(
                identityAuthUrl('signup', '/studio/music', 'localhost:3000'),
            )
        }
    })

    it('keeps configured staging sign-in local only on non-loopback hosts', async () => {
        const previous = process.env.HANASAND_STAGING_LOCAL_AUTH_UI
        process.env.HANASAND_STAGING_LOCAL_AUTH_UI = '1'
        try {
            const stagingLogin = await proxy(
                new NextRequest('https://staging.hanasand.com/login?path=%2Fai'),
            )
            expect(stagingLogin.status).toBe(200)
            expect(stagingLogin.headers.get('x-middleware-next')).toBe('1')

            const localhostLogin = await proxy(
                new NextRequest('http://127.0.0.1:3280/login?path=%2Fai'),
            )
            expect(localhostLogin.status).toBe(307)
            expect(localhostLogin.headers.get('location')).toBe(identityAuthUrl('login', '/ai'))

            const signup = await proxy(new NextRequest('http://127.0.0.1:3280/signup?path=%2Fai'))
            expect(signup.status).toBe(307)
            expect(signup.headers.get('location')).toBe(identityAuthUrl('signup', '/ai'))
        } finally {
            if (previous === undefined) delete process.env.HANASAND_STAGING_LOCAL_AUTH_UI
            else process.env.HANASAND_STAGING_LOCAL_AUTH_UI = previous
        }
    })
})
