import { canDeploySource } from '../src/utils/ai/deploymentSource'
import { expect, test } from 'bun:test'
import { gitProvider } from '../src/app/dashboard/repositories/provider'
import { latestPatch, deploymentContext } from '../src/app/dashboard/deployments/incident'

test('import accepts repository roots and keeps private tokens limited to GitHub',()=>{
    expect(gitProvider('https://github.com/fixture/application.git')).toBe('GitHub')
    expect(gitProvider('https://gitlab.com/team/subteam/site/')).toBe('GitLab')
    for (const url of ['http://github.com/a/b','https://github.com/a/b/tree/main','https://github.com/../b',
        'https://github.com@mirror.invalid/a/b','https://gitlab.com/a/b?token=example','https://github.com/a/b#x'])
        expect(gitProvider(url)).toBeNull()
})

test('only completed assistant diffs appear in review and oversized output is explicitly marked',()=>{
    const diff = (body: string) => 'Patch\n```diff\n'+body+'\n```'
    const msg = {id:'a', role:'assistant', content:diff('+ old'), createdAt:'2026-01-01'} as const
    expect(latestPatch([msg,{...msg,role:'user',content:diff('+ user')},{...msg,error:true,content:diff('+ error')},
        {...msg,pending:true,content:diff('+ draft')}])?.code).toBe('+ old')
    expect(latestPatch([{...msg,content:diff('x'.repeat(24001))}])?.truncated).toBe(true)
    expect(latestPatch([])).toBeNull()
})

test('deployment evidence includes the service but excludes raw launch output and secrets',()=>{
    const result = deploymentContext({serviceName:'store', vmName:'vm-01', stackType:'nextjs_docker',
        status:'failed', updatedAt:'2026-01-01',failureReason:'private',events:[
            {stage:'build',message:'private',timestamp:'2026-01-01'}
        ]} as AIDeployment)
    expect(result).toContain('Deployment on store on vm-01.')
    expect(result).toContain('build')
    expect(result).not.toContain('private')
})

test('only a matching, unambiguous provider root may use the VM deployment bridge',()=>{
    const repo = {sourceUrl:'https://github.com/acme/shop/tree/main', fullName:'acme/shop', branch:'main',sourcePath:''}
    expect(canDeploySource(repo)).toBe(true)
    expect(canDeploySource({...repo,sourceUrl:'https://github.com/acme/shop.git'})).toBe(true)
    expect(canDeploySource(null)).toBe(false)
    for (const sourceUrl of ['','https://github.com@elsewhere.invalid/acme/shop','https://gitlab.com/acme/shop',
        'https://github.com/acme/different','https://github.com/acme/shop/tree/dev','https://github.com/acme/shop?ref=main'])
        expect(canDeploySource({...repo,sourceUrl})).toBe(false)
    expect(canDeploySource({...repo,sourcePath:'subdir'})).toBe(false)
    expect(canDeploySource({...repo,fullName:'gitlab.com/acme/shop'})).toBe(false)
})

test('GitLab nested paths match the complete repository',()=>{
    const repo = {sourceUrl:'https://gitlab.com/org/team/shop/tree/main', fullName:'gitlab.com/org/team/shop', branch:'main',sourcePath:''}
    expect(canDeploySource(repo)).toBe(true)
    expect(canDeploySource({...repo,sourceUrl:'https://gitlab.com/team/shop'})).toBe(false)
    expect(canDeploySource({...repo,sourceUrl:'https://github.com/team/shop'})).toBe(false)
})
