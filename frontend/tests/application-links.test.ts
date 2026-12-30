import { expect, test } from 'bun:test'
import { appLink, githubRoot } from '../src/app/dashboard/applications/links'
import { operations } from '../src/app/dashboard/activity/operations'
import { canonicalAppPath } from '../src/utils/routes/appRoutes'

const deployment = {ownerId:'owner', serviceName:'web', vmName:'north', repositoryId:'repo',
    createdAt:'2026-01-01', updatedAt:'2026-01-01', id:'1', status:'running', accessPolicy:'owner_only',
    previewUrl:null, healthcheckUrl:'http://127.0.0.1:3000/ready'} as const

test('the same link resolves across launches and separates identical names on different servers', () => {
    const apps = operations([deployment, {...deployment, id:'2', createdAt:'2026-02-01'},
        {...deployment, vmName:'south', id:'3'}], [], 'owner')
    expect(apps).toHaveLength(2)
    expect(apps[0]).toMatchObject({id:'2', guestPort:3000, endpoint:''})
    expect(appLink(apps[0])).toBe(appLink(deployment))
    expect(appLink(apps[1])).not.toBe(appLink(deployment))
    expect(canonicalAppPath('/dashboard/applications')).toBe('/applications')
})

test('public import accepts only repository roots, without credentials or branch ambiguity', () => {
    expect(githubRoot('https://github.com/team/shop.git')).toBe('team/shop')
    expect(githubRoot('team/shop/')).toBe('team/shop')
    for (const address of ['https://other.org/team/shop','https://user:pass@github.com/team/shop',
        'team/shop?token=x','team/shop/tree/main','team/..','/team/shop']) expect(githubRoot(address)).toBe('')
})
