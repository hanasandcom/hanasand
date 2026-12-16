import { expect, mock, test } from 'bun:test'

const redirects: string[] = []
mock.module('next/navigation', () => ({
    redirect: (url: string) => {
        redirects.push(url)
        throw new Error('redirect')
    },
}))
mock.module('next/headers', () => ({
    headers: async () => new Headers({ host: 'localhost:3000' }),
}))
const { default: LoginEntryPage } = await import('../src/app/login/page')

test('login entry always redirects to Identity with the requested return path', async () => {
    redirects.length = 0
    await expect(LoginEntryPage({ searchParams: Promise.resolve({ path: '/ai' }) })).rejects.toThrow('redirect')
    expect(redirects.at(-1)).toBe('https://identity.hanasand.com/login?returnTo=http%3A%2F%2Flocalhost%3A3000%2Fai')
})
