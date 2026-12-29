import { expect,test } from 'bun:test'
import { notices } from '../src/app/dashboard/notifications/feed'
import { workflowDraft } from '../src/app/dashboard/automation/workflows'
import { validateAutomationDraft } from '../src/app/dashboard/automation/automationDraft'
import { canonicalAppPath,appPagePath,hasAppSidebar } from '../src/utils/routes/appRoutes'
import { matchCommand,commandRoutes } from '../src/components/header/siteSearch/commandRoutes'

test('private hub routes round trip through the sidebar and command search',()=>{
    for (const href of ['/resources','/notifications','/agent-activity','/automation/workflows']) {
        expect(appPagePath(href)).toStartWith('/dashboard/')
        expect(canonicalAppPath(appPagePath(href))).toBe(href)
        expect(hasAppSidebar(href)).toBe(true)
    }
    expect(matchCommand(commandRoutes([],true),'Watch deployment events')[0].href).toBe('/automation/health?setup=deploy')
    expect(matchCommand(commandRoutes([],false),'Watch deployment events')).toHaveLength(0)
})

test('templates are valid after the user supplies their own endpoint',()=>{
    expect(validateAutomationDraft(workflowDraft('deploy'))).toBeNull()
    for (const key of ['web','logs']) {
        const draft = workflowDraft(key)
        expect(validateAutomationDraft(draft)?.field).toBe('url')
        expect(validateAutomationDraft({...draft,targetUrl:'https://example.org/metrics'})).toBeNull()
    }
})

test('quota warnings start at 80%, closed cases are omitted, failed releases link to chat',()=>{
    const meter = {key:'aiTokens',used:79,limit:100,resetsAt:'2026-12-30'}
    expect(notices([],[],[meter])).toEqual([])
    const result = notices([{id:'a',title:'Closed',status:'resolved'}],[],[{...meter,used:80}],
        [{id:'b',serviceName:'app',updatedAt:'2026-12-05',conversationId:'a/b',status:'failed'}])
    expect(result.map(row=>row.href)).toEqual(['/subscription','/ai/a%2Fb'])
})
