import {test,expect} from 'bun:test'
import {searchResult,testApp} from '../helpers/public-ti-v1.ts'

test('only publishes reviewed relationships attached to visible evidence',async()=>{
    const link={from:'APT29',relation:'reported partner',to:'Fixture',reviewState:'confirmed',captureIds:['shown','private']}
    const result={...searchResult,queryKind:'actor' as const,sources:[{...searchResult.sources[0],captureId:'shown'}],
        ttps:[{...searchResult.ttps[0],sourceIds:['src-1','hidden']}],
        actorRelationships:[link,{...link,reviewState:'rejected'},{...link,from:'Other'},{...link,captureIds:['private']}],
        actorIntelligence:{attributionEvidence:{sourceId:'src-1'},businessModel:{revenueShareClaims:[{value:'private',reviewState:'confirmed',sourceIds:['src-1']}]}}}
    const app=await testApp(undefined,async()=>result)
    const response=await app.inject({method:'POST',url:'/api/v1/ti/search',payload:{query:'APT29'}})
    expect(response.statusCode).toBe(200)
    const body=response.json()
    expect(body.actorRelationships).toHaveLength(1)
    expect(body.actorIntelligence.attributionEvidence.sourceName).toBe('Public report')
    expect(body.actorIntelligence.cooperation[0].kind).toBe('revenueShareClaims')
    expect(body.ttps[0].sourceIds).toEqual(['src-1'])
    expect(response.body).not.toContain('private')
})
