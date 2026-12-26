import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { isHanasandOrganizationMember } from '../src/utils/organizations/hanasandMembership'
import { asFetch } from './helpers/fetch'

test('code access requires active membership in the Hanasand organization', async() => {
    const originalFetch = globalThis.fetch
    const requests: { url: string, headers: Headers }[] = []
    const session = { id: 'member-id', token: 'member-token' }
    const isMember = () => isHanasandOrganizationMember(session.token, session.id, session)
    try {
        globalThis.fetch = asFetch((async(url: unknown, options?: RequestInit) => {
            requests.push({ url: String(url), headers: new Headers(options?.headers) })
            return Response.json({ member: true, canEdit: false })
        }))
        assert.equal(await isMember(), true)
        assert.ok(requests[0].url.endsWith('/thesis/access'))
        assert.equal(requests[0].headers.get('Authorization'), 'Bearer member-token')
        assert.equal(requests[0].headers.get('id'), 'member-id')

        globalThis.fetch = asFetch((async() => Response.json({ member: false, canEdit: false })))
        assert.equal(await isMember(), false)
        globalThis.fetch = asFetch((async() => Response.json({}, { status: 403 })))
        assert.equal(await isMember(), false)
        globalThis.fetch = asFetch((async() => Response.json({}, { status: 503 })))
        await assert.rejects(isMember(), /membership could not be checked/)
        globalThis.fetch = asFetch((async() => Response.json({ member: 'yes' })))
        await assert.rejects(isMember(), /response was invalid/)
    } finally { globalThis.fetch = originalFetch }
})

test('code access reuses the organization result from an already verified route session', async() => {
    const originalFetch = globalThis.fetch
    let requests = 0
    try {
        globalThis.fetch = asFetch((async() => {
            requests += 1
            return Response.json({ member: false })
        }))
        assert.equal(await isHanasandOrganizationMember('member-token', 'member-id', {
            id: 'member-id', token: 'member-token', canViewInternalPages: true,
        }), true)
        assert.equal(await isHanasandOrganizationMember('member-token', 'member-id', {
            id: 'member-id', token: 'member-token', canViewInternalPages: false,
        }), false)
        assert.equal(requests, 0)
    } finally { globalThis.fetch = originalFetch }
})
