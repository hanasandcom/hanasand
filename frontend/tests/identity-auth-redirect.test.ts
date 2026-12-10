import { describe, expect, test } from 'bun:test'
import { identityApiUrl } from '../src/utils/auth/authApiUrl'
import {
    identityAuthUrl,
    isLoopbackHost,
    isStagingLocalAuthUiEnabled,
} from '../src/utils/auth/identityRedirect'

describe('Identity redirects', () => {
    test('local login UI is enabled only by the exact staging opt-in', () => {
        expect(isStagingLocalAuthUiEnabled('1')).toBe(true)
        expect(isStagingLocalAuthUiEnabled(undefined)).toBe(false)
        expect(isStagingLocalAuthUiEnabled('0')).toBe(false)
        expect(isStagingLocalAuthUiEnabled('true')).toBe(false)
    })

    test('detects loopback hosts for local-auth restrictions', () => {
        expect(isLoopbackHost('localhost:3000')).toBe(true)
        expect(isLoopbackHost('127.0.0.1:3000')).toBe(true)
        expect(isLoopbackHost('[::1]:3000')).toBe(true)
        expect(isLoopbackHost('localhost.evil.example')).toBe(false)
        expect(isLoopbackHost(undefined)).toBe(false)
    })

    test('localhost login uses the remote Hanasand API', () => {
        expect(identityApiUrl({ headers: new Headers({ host: 'localhost:3000' }) })).toBe(
            'https://api.hanasand.com/api',
        )
        expect(identityApiUrl({ headers: new Headers({ host: '127.0.0.1:3000' }) })).toBe(
            'https://api.hanasand.com/api',
        )
    })

    test('local development login returns to the exact local Hanasand instance', () => {
        expect(identityAuthUrl('login', '/studio/music', 'localhost:3000')).toBe(
            `https://identity.hanasand.com/login?returnTo=${encodeURIComponent('http://localhost:3000/studio/music')}`,
        )
        expect(identityAuthUrl('signup', '/studio/music', '127.0.0.1:3000')).toBe(
            `https://identity.hanasand.com/signup?returnTo=${encodeURIComponent('http://127.0.0.1:3000/studio/music')}`,
        )
        expect(identityAuthUrl('login', '/studio/music', 'localhost.evil.example:3000')).toBe(
            `https://identity.hanasand.com/login?returnTo=${encodeURIComponent('https://hanasand.com/studio/music')}`,
        )
    })

    test('login and signup return to the requested Hanasand path', () => {
        const appDestination = 'https://hanasand.com/dashboard?tab=files#recent'
        expect(identityAuthUrl('login', '/dashboard?tab=files#recent')).toBe(
            `https://identity.hanasand.com/login?returnTo=${encodeURIComponent(appDestination)}`,
        )
        expect(identityAuthUrl('signup', '/dashboard')).toBe(
            `https://identity.hanasand.com/signup?returnTo=${encodeURIComponent('https://hanasand.com/dashboard')}`,
        )
    })

    test('rejects external and protocol-relative return paths', () => {
        expect(identityAuthUrl('login', '//evil.example/steal')).toBe(
            `https://identity.hanasand.com/login?returnTo=${encodeURIComponent('https://hanasand.com/dashboard')}`,
        )
        expect(identityAuthUrl('signup', 'https://evil.example/')).toBe(
            `https://identity.hanasand.com/signup?returnTo=${encodeURIComponent('https://hanasand.com/dashboard')}`,
        )
    })
})
