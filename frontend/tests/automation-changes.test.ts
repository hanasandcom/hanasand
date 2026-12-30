import {expect,test} from 'bun:test'
import {workflowDraft} from '../src/app/dashboard/automation/workflows'
import {parseDraft} from '../src/app/dashboard/automation/workflows/draft'
import {validateAutomationDraft} from '../src/app/dashboard/automation/automationDraft'

test('website changes schedule uses warning delivery and requires a reviewed URL',()=>{
    const draft=workflowDraft('sandbox')
    expect(draft).toMatchObject({monitoringType:'changes',intervalMinutes:60,notifyWarnings:true})
    expect(validateAutomationDraft(draft)?.field).toBe('url')
    expect(validateAutomationDraft({...draft,targetUrl:'https://example.org'})).toBeNull()
    const generated=parseDraft(JSON.stringify({type:'sandbox',name:'Check',description:'Monitor',minutes:60,id:'a',targetUrl:'https://example.org'}),'a')
    expect(generated).toMatchObject({monitoringType:'changes',targetUrl:'',status:'paused'})
})
