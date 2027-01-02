import { expect, test } from 'bun:test'
import { connectedSource, launchSettings, starters } from '../src/app/dashboard/applications/starters'
import { githubRoot } from '../src/app/dashboard/applications/links'
import { detectLaunch } from '../src/app/dashboard/applications/deliveryModel'
import { canDeploySource } from '../src/utils/ai/deploymentSource'

test('both examples use the public root import and lead to compatible launch defaults', () => {
    for (const {repo,kind} of starters) {
        const sourceUrl = 'https://github.com/'+repo
        expect(githubRoot(sourceUrl)).toBe(repo)
        expect(canDeploySource({fullName:repo, sourceUrl, sourcePath:'', branch:'main'})).toBe(true)
        expect(connectedSource([],repo)).toEqual({action:'connect'})
        const port = kind==='site' ? 3000 : 8080
        const profile = detectLaunch([{path:'Dockerfile', content:'EXPOSE '+port}])
        expect(profile).toMatchObject({port,health:'/'})
    }
})

test('reusing an owned starter selects the exact conversation without creating another import', () => {
    const name = starters[0].repo
    const source = {name, id:'chat&new=0', owned:true, deployable:true}
    const match = connectedSource([{...source,owned:false,id:'shared'},source],name.toUpperCase())
    expect(match).toEqual({action:'select',id:source.id})
    if (match.action==='select') expect(launchSettings(match.id)).toBe('/applications?new=1&source=chat%26new%3D0')
    expect(connectedSource([{...source,owned:false}],name).action).toBe('review')
    expect(connectedSource([{...source,deployable:false}],name).action).toBe('review')
    expect(connectedSource([source,{...source,id:'other'}],name).action).toBe('review')
})
