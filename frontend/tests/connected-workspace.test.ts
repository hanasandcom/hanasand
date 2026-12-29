import { test,expect } from 'bun:test'
import { parseDraft, promptForDraft } from '../src/app/dashboard/automation/workflows/draft'
import { appPagePath,canonicalAppPath,hasAppSidebar } from '../src/utils/routes/appRoutes'
import { pageTopic,redact } from '../src/components/ai/assistant/pageContext'

test('AI suggestions require matching request and cannot activate or specify destinations',()=>{
    const input = JSON.stringify({id:'a',type:'web',name:'Store',description:'Check store',minutes:10,
        targetUrl:'https://example.org',notificationDestinations:['user'],status:'active',actionType:'system_alert'})
    expect(parseDraft(input,'other')).toBeNull()
    expect(parseDraft('invalid','a')).toBeNull()
    expect(parseDraft(input,'a')).toMatchObject({intervalMinutes:10,targetUrl:'',notificationDestinations:[],
        status:'paused',actionType:'agent_prompt'})
    expect(promptForDraft('Remind me daily','a')).toContain('Remind me daily')
})

test('workspace navigation uses protected dashboard paths',()=>{
    for (const route of ['/deployments','/infrastructure','/setup','/timeline']) {
        expect(appPagePath(route)).toBe('/dashboard'+route)
        expect(canonicalAppPath(appPagePath(route))).toBe(route)
        expect(hasAppSidebar(route)).toBe(true)
    }
})

test('sidebar resolves resources and removes credentials from context',()=>{
    expect(pageTopic('/vms/web-01').id).toBe('web-01')
    expect(redact('token=do-not-send')).not.toContain('do-not-send')
    expect(redact('https://example.org/path?key=hidden')).not.toContain('hidden')
})
