import {expect,test} from 'bun:test'
import {renderToStaticMarkup} from 'react-dom/server'
import {workflowDraft} from '../src/app/dashboard/automation/workflows'
import {validateAutomationDraft} from '../src/app/dashboard/automation/automationDraft'
import {BrowserMonitor,BrowserArtifacts,chooseMonitor} from '../src/app/dashboard/automation/browserMonitor'

test('source and browser monitoring require separate choices',()=>{
    const source=workflowDraft('sandbox')
    const browser=chooseMonitor({...source,intervalMinutes:10,targetUrl:'https://example.org'},'browser')
    expect(browser.intervalMinutes).toBe(60)
    expect(browser.monitoringType).toBe('browser')
    expect(validateAutomationDraft(browser)).toBeNull()
    expect(validateAutomationDraft({...browser,intervalMinutes:59})?.field).toBe('schedule')
    for(const targetUrl of ['http://example.org','https://example.org/?token=abcd','https://127.0.0.1','https://example.org/private','https://x.internal','https://user@example.org']){
        expect(validateAutomationDraft({...browser,targetUrl})?.field).toBe('url')
    }
    expect(renderToStaticMarkup(<BrowserMonitor draft={browser} onChange={()=>{}}/>)).toContain('external providers')
})

test('push trigger is optional, independently targeted and cleared on switch',()=>{
    const push=workflowDraft('deploy')
    expect(validateAutomationDraft(push)).toBeNull()
    const draft={...push,browserTarget:'https://example.org/'}
    expect(validateAutomationDraft(draft)).toBeNull()
    expect(validateAutomationDraft({...draft,browserTarget:'https://example.org/secret'})?.field).toBe('browserTarget')
    expect(chooseMonitor(draft,'browser').browserTarget).toBeUndefined()
    expect(chooseMonitor(draft,'browser').targetUrl).toBe('')
    expect(renderToStaticMarkup(<BrowserMonitor draft={draft} onChange={()=>{}}/>)).toContain('https://example.org/')
})

test('check results expose concise evidence and only internal report links',()=>{
    const link={type:'link' as const,label:'Sandbox report',href:'/sandbox/abc?run=123',text:null,createdAt:''}
    const html=renderToStaticMarkup(<BrowserArtifacts items={[link,{...link,href:'https://not.example/'},{...link,type:'log',label:'Visual change',text:'4%'},{...link,type:'log',label:'Reputation',text:'0/94'}]}/>)
    expect(html).toContain('4%')
    expect(html).toContain('0/94')
    expect(html).toContain('/sandbox/abc?run=123')
    expect(html).not.toContain('not.example')
})
